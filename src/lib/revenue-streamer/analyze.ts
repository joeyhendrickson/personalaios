import 'server-only'

import { generateObject } from 'ai'
import { z } from 'zod'
import { openaiChatModel } from '@/lib/ai/default-openai-model'
import { logAfterVercelSdkCall } from '@/lib/ai/usage-logger'
import { resolveRevenueStreamerAnalyzeModelId } from '@/lib/ai/openai-model-id'
import type { RsLifeContext, RsStreamKind, RsStreamSource } from './types'
import { formatContextForPrompt } from './context'
import { computeStreamScores, rankCompositeScore } from './scoring'
import { inferMaxMonthlyRevenueUsd, reconcileMonthlyRevenueUsd } from './revenue-estimate'

const extractTableSchema = z.object({
  rows: z
    .array(
      z.object({
        title: z.string().min(2).max(160),
        description: z.string().min(8).max(1200),
        evidence: z.string().min(4).max(400),
        monthly_income_usd: z.number().min(0).max(1_000_000_000),
        kind: z.enum(['product', 'service', 'existing']),
        time_to_revenue_months: z.number().min(0).max(120),
      })
    )
    .min(1)
    .max(24),
})

const verifyTableSchema = z.object({
  rows: z
    .array(
      z.object({
        title: z.string().min(2).max(160),
        kept: z.boolean(),
        description: z.string().max(1200),
        evidence: z.string().max(400),
        monthly_income_usd: z.number().min(0).max(1_000_000_000),
        kind: z.enum(['product', 'service', 'existing']),
        time_to_revenue_months: z.number().min(0).max(120),
        match_quality: z.enum(['exact', 'paraphrase', 'unsupported']),
        verification_note: z.string().max(500),
      })
    )
    .min(1)
    .max(24),
})

const branchExpansionSchema = z.object({
  expansions: z
    .array(
      z.object({
        parent_title: z.string().min(2).max(160),
        branches: z
          .array(
            z.object({
              title: z.string().min(2).max(160),
              description: z.string().min(8).max(1200),
              monthly_income_usd: z.number().min(0).max(1_000_000_000),
              kind: z.enum(['product', 'service', 'branch']),
              time_to_revenue_months: z.number().min(0).max(120),
              expansion_rationale: z.string().max(600),
            })
          )
          .min(1)
          .max(2),
      })
    )
    .max(24),
})

export type AnalyzeStreamDraft = {
  title: string
  description: string
  kind: RsStreamKind
  source: RsStreamSource
  parent_title: string | null
  difficulty: number
  probability: number
  value_score: number
  estimated_months: number
  estimated_monthly_revenue_usd: number
  rationale: string
}

type AnalyzeLogCtx = { userId: string; route: string }

function revenueStreamerModel() {
  return openaiChatModel(resolveRevenueStreamerAnalyzeModelId())
}

export function buildFallbackAnalysis(
  streamText: string,
  ctx: RsLifeContext
): {
  streams: AnalyzeStreamDraft[]
  recommendedTitle: string
} {
  const chunks = streamText
    .split(/[\n.;]+/)
    .map((c) => c.trim())
    .filter((c) => c.length > 12)
    .slice(0, 10)

  const base: AnalyzeStreamDraft[] = chunks.map((chunk) => {
    const monthly =
      inferMaxMonthlyRevenueUsd(chunk) ??
      (/(\$?\s*\d{1,3}(?:,\d{3})+|\$?\s*\d{2,5})/.test(chunk) ? 2500 : 1500)
    const kind: RsStreamKind = /product|course|ebook|app|template|saas/i.test(chunk)
      ? 'product'
      : 'service'
    const scores = computeStreamScores(
      {
        title: chunk.slice(0, 80),
        description: chunk.slice(0, 500),
        kind,
        source: 'user',
        estimated_monthly_revenue_usd: monthly,
      },
      ctx
    )
    return {
      title: chunk.slice(0, 80) || 'Income idea',
      description: chunk.slice(0, 500),
      kind,
      source: 'user' as const,
      parent_title: null,
      difficulty: scores.difficulty,
      probability: scores.probability,
      value_score: scores.value_score,
      estimated_months: scores.estimated_months,
      estimated_monthly_revenue_usd: monthly,
      rationale: scores.rationale,
    }
  })

  const branches: AnalyzeStreamDraft[] = base
    .slice(0, Math.min(5, base.length))
    .flatMap((parent) => {
      const monthly = Math.round(parent.estimated_monthly_revenue_usd * 1.15)
      const scores = computeStreamScores(
        {
          title: `Packaged: ${parent.title.slice(0, 48)}`,
          description: `Productize "${parent.title}" into a repeatable offer with defined scope and pricing.`,
          kind: 'product',
          source: 'ai_branch',
          estimated_monthly_revenue_usd: monthly,
          estimated_months: parent.estimated_months + 1,
        },
        ctx
      )
      return [
        {
          title: `Packaged: ${parent.title.slice(0, 48)}`,
          description: `Productize "${parent.title}" into a repeatable offer with defined scope and pricing.`,
          kind: 'product' as const,
          source: 'ai_branch' as const,
          parent_title: parent.title,
          difficulty: scores.difficulty,
          probability: scores.probability,
          value_score: scores.value_score,
          estimated_months: scores.estimated_months,
          estimated_monthly_revenue_usd: monthly,
          rationale: `${scores.rationale} Predictive branch.`,
        },
      ]
    })

  const streams = [...base, ...branches]
  const userOnly = streams.filter((s) => s.source === 'user')
  const ranked = [...userOnly].sort(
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
  const recommendedTitle = ranked[0]?.title ?? streams[0]?.title ?? 'Top stream'

  return { streams, recommendedTitle }
}

async function runAnalyzeStep<S extends z.ZodType>(
  schema: S,
  system: string,
  prompt: string,
  logCtx: AnalyzeLogCtx | undefined,
  action: string
): Promise<z.infer<S>> {
  const modelId = resolveRevenueStreamerAnalyzeModelId()
  const startMs = Date.now()
  const result = await generateObject({
    model: revenueStreamerModel(),
    schema,
    system,
    prompt,
  })
  if (logCtx) {
    await logAfterVercelSdkCall({
      startMs,
      userId: logCtx.userId,
      module: 'revenue_streamer',
      action,
      route: logCtx.route,
      model: modelId,
      description: 'Revenue Streamer analyze pipeline step',
      result,
    })
  }
  return result.object as z.infer<S>
}

function draftsFromVerified(
  verifiedRows: z.infer<typeof verifyTableSchema>['rows'],
  branches: z.infer<typeof branchExpansionSchema>['expansions'],
  ctx: RsLifeContext,
  userWriteUp?: string
): AnalyzeStreamDraft[] {
  const kept = verifiedRows.filter((r) => r.kept && r.match_quality !== 'unsupported')

  const userStreams: AnalyzeStreamDraft[] = kept.map((row) => {
    const monthly = reconcileMonthlyRevenueUsd(
      row.monthly_income_usd,
      userWriteUp ?? '',
      row.title,
      row.description,
      row.evidence
    )
    const scores = computeStreamScores(
      {
        title: row.title,
        description: row.description,
        kind: row.kind,
        source: 'user',
        estimated_monthly_revenue_usd: monthly,
        estimated_months: row.time_to_revenue_months,
      },
      ctx
    )
    return {
      title: row.title,
      description: row.description,
      kind: row.kind,
      source: 'user',
      parent_title: null,
      difficulty: scores.difficulty,
      probability: scores.probability,
      value_score: scores.value_score,
      estimated_months: scores.estimated_months,
      estimated_monthly_revenue_usd: monthly,
      rationale: `${scores.rationale} Verified: ${row.verification_note}`,
    }
  })

  const titleSet = new Set(userStreams.map((s) => s.title.toLowerCase()))
  const branchDrafts: AnalyzeStreamDraft[] = []

  for (const expansion of branches) {
    if (!titleSet.has(expansion.parent_title.toLowerCase())) continue
    for (const branch of expansion.branches.slice(0, 2)) {
      const scores = computeStreamScores(
        {
          title: branch.title,
          description: branch.description,
          kind: branch.kind === 'branch' ? 'product' : branch.kind,
          source: 'ai_branch',
          estimated_monthly_revenue_usd: branch.monthly_income_usd,
          estimated_months: branch.time_to_revenue_months,
        },
        ctx
      )
      branchDrafts.push({
        title: branch.title,
        description: branch.description,
        kind: branch.kind === 'branch' ? 'product' : branch.kind,
        source: 'ai_branch',
        parent_title: expansion.parent_title,
        difficulty: scores.difficulty,
        probability: scores.probability,
        value_score: scores.value_score,
        estimated_months: scores.estimated_months,
        estimated_monthly_revenue_usd: branch.monthly_income_usd,
        rationale: `${scores.rationale} Branch logic: ${branch.expansion_rationale}`,
      })
    }
  }

  return [...userStreams, ...branchDrafts]
}

export async function analyzeRevenueStream(
  streamText: string,
  ctx: RsLifeContext,
  logCtx?: AnalyzeLogCtx
): Promise<{ streams: AnalyzeStreamDraft[]; recommendedTitle: string }> {
  const fallback = buildFallbackAnalysis(streamText, ctx)
  if (!process.env.OPENAI_API_KEY?.trim()) return fallback

  const trimmed = streamText.slice(0, 45000)
  const contextBlock = formatContextForPrompt(ctx)

  try {
    const table = await runAnalyzeStep(
      extractTableSchema,
      `You are step 1 of Revenue Streamer inside LifeStacks.
Turn the user's stream-of-consciousness write-up into a FACTUAL TABLE of revenue streams they explicitly mentioned.

Rules:
- Each row is ONE distinct way they could make money (not a duplicate).
- description: a clear factual statement of the opportunity (who pays, for what).
- evidence: a short phrase copied or tightly paraphrased from their text that proves they mentioned it.
- monthly_income_usd: TOTAL realistic monthly revenue in USD at the capacity they describe — if they give a per-user/per-seat price AND a max customers/users/subscribers, multiply (e.g. $400/mo × 20 users = 8000). Never store per-seat price as total monthly unless only one seat.
- Do NOT invent streams they did not imply. Split compound sentences into separate rows when needed.
- kind: product | service | existing (already have asset/income they named).`,
      `${contextBlock}\n\nUSER WRITE-UP:\n"""\n${trimmed}\n"""`,
      logCtx,
      'extract_revenue_table'
    )

    const verified = await runAnalyzeStep(
      verifyTableSchema,
      `You are step 2 of Revenue Streamer. Verify the extraction table against the original write-up.

For each candidate row:
- kept=false if the stream is invented or not supported by the write-up.
- match_quality=unsupported if evidence cannot be tied to the write-up.
- Adjust description/monthly_income_usd/time_to_revenue_months only to better match what they wrote.
- monthly_income_usd must equal total monthly revenue at max capacity when both unit price and max users/customers appear in the write-up (multiply).
- verification_note: one sentence on how it matches (or why rejected).`,
      `${contextBlock}\n\nUSER WRITE-UP:\n"""\n${trimmed}\n"""\n\nEXTRACTION TABLE:\n${JSON.stringify(table.rows, null, 2)}`,
      logCtx,
      'verify_revenue_table'
    )

    const keptRows = verified.rows.filter((r) => r.kept && r.match_quality !== 'unsupported')
    if (keptRows.length === 0) {
      return fallback
    }

    const expansions = await runAnalyzeStep(
      branchExpansionSchema,
      `You are step 3 of Revenue Streamer. Predictive expansion only.

For EACH verified parent stream, propose 1-2 NEW revenue streams (source will be ai_branch) that logically extend the parent's description — productized offers, adjacent services, or leveraged distribution they did NOT name but fit their skills.

Rules:
- parent_title must match a verified row title exactly.
- branches: max 2 per parent, min 1 when expansion is reasonable; skip parents with no sensible branch in expansions array.
- monthly_income_usd: approximate monthly potential for the new idea.
- expansion_rationale: how this extends the parent stream.`,
      `${contextBlock}\n\nVERIFIED TABLE:\n${JSON.stringify(keptRows, null, 2)}`,
      logCtx,
      'expand_revenue_branches'
    )

    const streams = draftsFromVerified(keptRows, expansions.expansions, ctx, trimmed)
    if (streams.length === 0) return fallback

    const userRoots = streams.filter((s) => s.source === 'user')
    const recommended =
      [...userRoots].sort(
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
      )[0]?.title ??
      userRoots[0]?.title ??
      streams[0].title

    return { streams, recommendedTitle: recommended }
  } catch {
    return fallback
  }
}

export function revenueStreamerAnalyzeModelId(): string {
  return resolveRevenueStreamerAnalyzeModelId()
}
