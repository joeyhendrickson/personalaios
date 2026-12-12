import 'server-only'

import { generateObject } from 'ai'
import { z } from 'zod'
import { openaiChatModel } from '@/lib/ai/default-openai-model'
import { logAfterVercelSdkCall, logAIUsage } from '@/lib/ai/usage-logger'
import { resolveRevenueStreamerAnalyzeModelId } from '@/lib/ai/openai-model-id'
import type { AnalyzeStreamDraft, RsLifeContext, RsStreamKind } from './types'
import { formatContextForPrompt } from './context'
import { computeStreamScores, rankCompositeScore, scoresWithModelHints } from './scoring'
import { inferMaxMonthlyRevenueUsd } from './revenue-estimate'
import { ensureStreamTitle } from './stream-title'
import { RS_STRATEGIC_ANALYZE_SYSTEM } from './analyze-prompt'
import {
  hashAnalyzeInput,
  readAnalyzeCache,
  writeAnalyzeCache,
  type RsAnalyzeCachePayload,
} from './analyze-cache'

const strategicAnalyzeSchema = z.object({
  portfolio_summary: z.string().min(20).max(900),
  recommended_title: z.string().min(3).max(80),
  streams: z
    .array(
      z.object({
        title: z.string().min(3).max(80),
        description: z.string().min(20).max(700),
        cluster: z.string().max(60).optional(),
        kind: z.enum(['product', 'service', 'existing']),
        monthly_revenue_usd: z.number().min(0).max(1_000_000_000),
        time_to_revenue_months: z.number().min(0).max(120),
        priority_rank: z.number().int().min(1).max(99),
        fit_note: z.string().min(4).max(220),
        difficulty_hint: z.number().int().min(1).max(10).optional(),
        probability_hint: z.number().int().min(1).max(10).optional(),
      })
    )
    .min(3)
    .max(14),
})

export type { AnalyzeStreamDraft } from './types'

export type AnalyzeRevenueResult = {
  streams: AnalyzeStreamDraft[]
  recommendedTitle: string
  portfolioSummary: string
  fromCache: boolean
  modelId: string
  analyzeCachePayload: Omit<RsAnalyzeCachePayload, 'v' | 'cachedAt'> | null
}

type AnalyzeLogCtx = { userId: string; route: string }

function revenueStreamerModel() {
  return openaiChatModel(resolveRevenueStreamerAnalyzeModelId())
}

function draftsFromStrategicModel(
  parsed: z.infer<typeof strategicAnalyzeSchema>,
  ctx: RsLifeContext
): AnalyzeStreamDraft[] {
  const sorted = [...parsed.streams].sort((a, b) => a.priority_rank - b.priority_rank)
  return sorted.map((row) => {
    const monthly = Math.max(0, Math.round(row.monthly_revenue_usd))
    const kind = row.kind as RsStreamKind
    const base = computeStreamScores(
      {
        title: row.title,
        description: row.description,
        kind,
        source: 'user',
        estimated_monthly_revenue_usd: monthly,
        estimated_months: row.time_to_revenue_months,
      },
      ctx
    )
    const scores = scoresWithModelHints(base, {
      priorityRank: row.priority_rank,
      streamCount: sorted.length,
      difficultyHint: row.difficulty_hint,
      probabilityHint: row.probability_hint,
      fitNote: row.fit_note,
      cluster: row.cluster,
    })
    const title = ensureStreamTitle(row.title, row.description)
    return {
      title,
      description: row.description.trim(),
      kind,
      source: 'user' as const,
      parent_title: null,
      difficulty: scores.difficulty,
      probability: scores.probability,
      value_score: scores.value_score,
      estimated_months: scores.estimated_months,
      estimated_monthly_revenue_usd: monthly,
      rationale: scores.rationale,
      cluster: row.cluster ?? null,
      priority_rank: row.priority_rank,
    }
  })
}

export function buildFallbackAnalysis(
  streamText: string,
  ctx: RsLifeContext
): Pick<AnalyzeRevenueResult, 'streams' | 'recommendedTitle' | 'portfolioSummary'> {
  const chunks = streamText
    .split(/[\n.;\n]+/)
    .map((c) => c.trim())
    .filter((c) => c.length > 20)
    .slice(0, 8)

  const streams: AnalyzeStreamDraft[] = chunks.map((chunk, i) => {
    const monthly =
      inferMaxMonthlyRevenueUsd(chunk) ??
      (/(\$?\s*\d{1,3}(?:,\d{3})+|\$?\s*\d{2,5})/.test(chunk) ? 2500 : 1500)
    const kind: RsStreamKind = /product|course|ebook|app|template|saas/i.test(chunk)
      ? 'product'
      : /consult|contract|rental|income|retainer/i.test(chunk)
        ? 'existing'
        : 'service'
    const description = chunk.slice(0, 480)
    const title = ensureStreamTitle(chunk.slice(0, 80), description)
    const scores = computeStreamScores(
      {
        title,
        description,
        kind,
        source: 'user',
        estimated_monthly_revenue_usd: monthly,
      },
      ctx
    )
    return {
      title,
      description,
      kind,
      source: 'user' as const,
      parent_title: null,
      difficulty: scores.difficulty,
      probability: scores.probability,
      value_score: scores.value_score,
      estimated_months: scores.estimated_months,
      estimated_monthly_revenue_usd: monthly,
      rationale: scores.rationale,
      priority_rank: i + 1,
    }
  })

  const ranked = [...streams].sort(
    (a, b) =>
      rankCompositeScore({
        difficulty: b.difficulty,
        probability: b.probability,
        value_score: b.value_score,
        estimated_months: b.estimated_months,
        rationale: '',
      }) -
      rankCompositeScore({
        difficulty: a.difficulty,
        probability: a.probability,
        value_score: a.value_score,
        estimated_months: a.estimated_months,
        rationale: '',
      })
  )

  return {
    streams,
    recommendedTitle: ranked[0]?.title ?? streams[0]?.title ?? 'Top stream',
    portfolioSummary:
      'Quick local extract (AI unavailable). Edit titles, merge duplicates, and set monthly estimates.',
  }
}

export function tryAnalyzeFromSessionCache(
  streamText: string,
  ctx: RsLifeContext,
  contextSnapshot: Record<string, unknown> | null | undefined,
  modelId: string
): AnalyzeRevenueResult | null {
  const cached = readAnalyzeCache(contextSnapshot, streamText, ctx)
  if (!cached) return null
  return {
    streams: cached.drafts,
    recommendedTitle: cached.recommendedTitle,
    portfolioSummary: cached.portfolioSummary,
    fromCache: true,
    modelId: cached.modelId || modelId,
    analyzeCachePayload: null,
  }
}

export async function analyzeRevenueStream(
  streamText: string,
  ctx: RsLifeContext,
  options?: {
    logCtx?: AnalyzeLogCtx
    forceRefresh?: boolean
    contextSnapshot?: Record<string, unknown> | null
  }
): Promise<AnalyzeRevenueResult> {
  const modelId = resolveRevenueStreamerAnalyzeModelId()
  const logCtx = options?.logCtx

  if (!options?.forceRefresh) {
    const hit = tryAnalyzeFromSessionCache(streamText, ctx, options?.contextSnapshot, modelId)
    if (hit) {
      if (logCtx) {
        const { textHash, contextHash } = hashAnalyzeInput(streamText, ctx)
        await logAIUsage({
          userId: logCtx.userId,
          module: 'revenue_streamer',
          action: 'analyze_cache_hit',
          route: logCtx.route,
          model: modelId,
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          description: 'Revenue Streamer analyze served from session cache (same text + context)',
          metadata: { textHash, contextHash },
        })
      }
      return hit
    }
  }

  const fallback = buildFallbackAnalysis(streamText, ctx)
  if (!process.env.OPENAI_API_KEY?.trim()) {
    return {
      ...fallback,
      fromCache: false,
      modelId,
      analyzeCachePayload: null,
    }
  }

  const trimmed = streamText.slice(0, 45000)
  const contextBlock = formatContextForPrompt(ctx)
  const userPrompt = `${contextBlock}

USER WRITE-UP:
"""
${trimmed}
"""

Return the prioritized portfolio JSON.`

  const startMs = Date.now()
  try {
    const result = await generateObject({
      model: revenueStreamerModel(),
      schema: strategicAnalyzeSchema,
      system: RS_STRATEGIC_ANALYZE_SYSTEM,
      prompt: userPrompt,
      maxOutputTokens: 3600,
    })

    if (logCtx) {
      await logAfterVercelSdkCall({
        startMs,
        userId: logCtx.userId,
        module: 'revenue_streamer',
        action: 'strategic_analyze',
        route: logCtx.route,
        model: modelId,
        description: 'Revenue Streamer single-pass strategic portfolio analyze',
        result,
      })
    }

    const parsed = result.object
    const streams = draftsFromStrategicModel(parsed, ctx)
    if (streams.length === 0) {
      return {
        ...fallback,
        fromCache: false,
        modelId,
        analyzeCachePayload: null,
      }
    }

    const recommendedTitle =
      streams.find((s) => s.title.toLowerCase() === parsed.recommended_title.trim().toLowerCase())
        ?.title ??
      streams.find((s) => s.priority_rank === 1)?.title ??
      streams[0].title

    const { textHash, contextHash } = hashAnalyzeInput(streamText, ctx)
    const analyzeCachePayload: Omit<RsAnalyzeCachePayload, 'v' | 'cachedAt'> = {
      textHash,
      contextHash,
      modelId,
      recommendedTitle,
      portfolioSummary: parsed.portfolio_summary.trim(),
      drafts: streams,
    }

    return {
      streams,
      recommendedTitle,
      portfolioSummary: parsed.portfolio_summary.trim(),
      fromCache: false,
      modelId,
      analyzeCachePayload,
    }
  } catch (e) {
    if (logCtx) {
      await logAfterVercelSdkCall({
        startMs,
        userId: logCtx.userId,
        module: 'revenue_streamer',
        action: 'strategic_analyze',
        route: logCtx.route,
        model: modelId,
        description: 'Revenue Streamer single-pass strategic portfolio analyze',
        status: 'failed',
        error: e instanceof Error ? e.message : 'Unknown error',
      })
    }
    return {
      ...fallback,
      fromCache: false,
      modelId,
      analyzeCachePayload: null,
    }
  }
}

export function revenueStreamerAnalyzeModelId(): string {
  return resolveRevenueStreamerAnalyzeModelId()
}

export { writeAnalyzeCache, hashAnalyzeInput } from './analyze-cache'
