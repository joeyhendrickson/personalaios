import 'server-only'

import { generateText } from 'ai'
import { z } from 'zod'
import { defaultOpenaiModel } from '@/lib/ai/default-openai-model'
import type { RsLifeContext, RsStreamKind, RsStreamSource } from './types'
import { formatContextForPrompt } from './context'

const analyzeResultSchema = z.object({
  streams: z
    .array(
      z.object({
        title: z.string().min(2).max(200),
        description: z.string().max(2000),
        kind: z.enum(['product', 'service', 'existing', 'branch']),
        source: z.enum(['user', 'ai_branch']),
        parent_title: z.string().max(200).nullable(),
        difficulty: z.number().int().min(1).max(10),
        probability: z.number().int().min(1).max(10),
        value_score: z.number().int().min(1).max(10),
        estimated_months: z.number().min(0).max(120),
        estimated_monthly_revenue_usd: z.number().min(0),
        rationale: z.string().max(1500),
      })
    )
    .min(1)
    .max(30),
  recommended_title: z.string().min(2).max(200),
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
    .filter((c) => c.length > 8)
    .slice(0, 12)

  const base: AnalyzeStreamDraft[] = chunks.map((chunk, i) => ({
    title: chunk.slice(0, 80) || `Income idea ${i + 1}`,
    description: chunk.slice(0, 500),
    kind: /product|course|ebook|app|template|saas/i.test(chunk) ? 'product' : 'service',
    source: 'user' as const,
    parent_title: null,
    difficulty: 5,
    probability: 5,
    value_score: 6,
    estimated_months: 3,
    estimated_monthly_revenue_usd: 1500,
    rationale: 'Extracted from your stream-of-consciousness writing.',
  }))

  const branches: AnalyzeStreamDraft[] = base.slice(0, 3).flatMap((parent) => [
    {
      title: `Packaged offer: ${parent.title.slice(0, 50)}`,
      description: `Turn "${parent.title}" into a repeatable productized deliverable with clear pricing.`,
      kind: 'product' as const,
      source: 'ai_branch' as const,
      parent_title: parent.title,
      difficulty: Math.min(10, parent.difficulty + 1),
      probability: Math.max(1, parent.probability - 1),
      value_score: Math.min(10, parent.value_score + 1),
      estimated_months: parent.estimated_months + 1,
      estimated_monthly_revenue_usd: Math.round(parent.estimated_monthly_revenue_usd * 1.2),
      rationale: 'Productizing an existing service often compounds margin and reach.',
    },
  ])

  const streams = [...base, ...branches].slice(0, 15)
  const ranked = [...streams].sort(
    (a, b) =>
      b.value_score * b.probability -
      b.difficulty * 0.5 -
      (a.value_score * a.probability - a.difficulty * 0.5)
  )
  const recommendedTitle = ranked[0]?.title ?? streams[0]?.title ?? 'Top stream'

  if (ctx.skills.length > 0 && streams[0]) {
    streams[0].rationale += ` Your listed skills (${ctx.skills.slice(0, 3).join(', ')}) may accelerate this path.`
  }

  return { streams, recommendedTitle }
}

export async function analyzeRevenueStream(
  streamText: string,
  ctx: RsLifeContext
): Promise<{ streams: AnalyzeStreamDraft[]; recommendedTitle: string }> {
  const fallback = buildFallbackAnalysis(streamText, ctx)
  if (!process.env.OPENAI_API_KEY?.trim()) return fallback

  const prompt = `You are the Revenue Streamer analyst inside LifeStacks.

The user wrote a stream-of-consciousness about ways they could make money. Extract:
1) Every revenue stream they explicitly mentioned (source: "user").
2) Additional branches they did NOT name but that logically extend their skills, assets, or mentions (source: "ai_branch"). Link branches with parent_title.

Score each stream for THIS user using their context:
- difficulty (1=easy for them, 10=very hard)
- probability of working (1=unlikely, 10=very likely given their profile)
- value_score (1=low upside, 10=highest upside for them)
- estimated_months until meaningful revenue
- estimated_monthly_revenue_usd (realistic, not fantasy)

Pick recommended_title: the single best balance of value, probability, and fit (not necessarily highest revenue).

Return ONLY valid JSON matching the schema.

${formatContextForPrompt(ctx)}

STREAM TEXT:
"""
${streamText.slice(0, 45000)}
"""`

  try {
    const { text } = await generateText({
      model: defaultOpenaiModel(),
      prompt,
      temperature: 0.35,
    })
    const jsonStart = text.indexOf('{')
    const jsonEnd = text.lastIndexOf('}')
    const parsed = analyzeResultSchema.parse(JSON.parse(text.slice(jsonStart, jsonEnd + 1)))
    return {
      streams: parsed.streams.map((s) => ({
        ...s,
        parent_title: s.parent_title,
      })),
      recommendedTitle: parsed.recommended_title,
    }
  } catch {
    return fallback
  }
}
