import 'server-only'

import { generateText } from 'ai'
import { z } from 'zod'
import { defaultOpenaiModel } from '@/lib/ai/default-openai-model'
import { logAfterVercelSdkCall } from '@/lib/ai/usage-logger'
import { resolveOpenAIModelId } from '@/lib/ai/openai-model-id'
import type { RsLifeContext, RsRoadmap, RsStream } from './types'
import { formatContextForPrompt } from './context'

const roadmapSchema = z.object({
  segments: z
    .array(
      z.object({
        stream_id: z.string().uuid(),
        start_week: z.number().int().min(0),
        duration_weeks: z.number().int().min(1),
        parallel_group: z.number().int().min(0),
      })
    )
    .min(1),
  projected_cumulative_revenue_usd: z.array(z.number().min(0)).min(1),
  notes: z.string().max(3000),
  meets_revenue_goal: z.boolean(),
  meets_time_goal: z.boolean(),
})

function weeksFromMonths(months: number | null | undefined): number {
  if (months == null || !Number.isFinite(months)) return 12
  return Math.max(4, Math.round(months * 4.33))
}

function fallbackRoadmap(
  streams: RsStream[],
  goalRevenueUsd: number | null,
  goalMonths: number | null
): RsRoadmap {
  const horizonWeeks = goalMonths ? Math.round(goalMonths * 4.33) : 52
  let week = 0
  const segments = streams.map((s, i) => {
    const duration = Math.max(
      2,
      Math.round((s.estimated_months ?? 3) * 4.33 * (1 + (s.difficulty - 5) * 0.05))
    )
    const parallel = i > 0 && s.probability >= 7 && s.difficulty <= 5 ? 1 : 0
    const start = parallel ? Math.max(0, week - Math.floor(duration / 2)) : week
    if (!parallel) week += duration
    return {
      stream_id: s.id,
      start_week: start,
      duration_weeks: duration,
      parallel_group: parallel,
    }
  })

  const projected: number[] = []
  let cumulative = 0
  for (let w = 1; w <= horizonWeeks; w++) {
    for (const s of streams) {
      const seg = segments.find((x) => x.stream_id === s.id)
      if (!seg) continue
      const revStart = seg.start_week + Math.floor(seg.duration_weeks * 0.6)
      if (w >= revStart) {
        cumulative += (s.estimated_monthly_revenue_usd ?? 0) / 4.33
      }
    }
    projected.push(Math.round(cumulative))
  }

  const finalRev = projected[projected.length - 1] ?? 0
  return {
    segments,
    projected_cumulative_revenue_usd: projected,
    notes:
      'Heuristic schedule: earlier, higher-probability streams first; some overlap when difficulty is low.',
    meets_revenue_goal: goalRevenueUsd == null ? true : finalRev >= goalRevenueUsd,
    meets_time_goal: true,
  }
}

export async function buildRevenueRoadmap(
  streams: RsStream[],
  ctx: RsLifeContext,
  goalRevenueUsd: number | null,
  goalMonths: number | null,
  logCtx?: { userId: string; route: string }
): Promise<RsRoadmap> {
  const fallback = fallbackRoadmap(streams, goalRevenueUsd, goalMonths)
  if (!process.env.OPENAI_API_KEY?.trim()) return fallback
  const startMs = Date.now()

  const streamBrief = streams
    .map(
      (s) =>
        `id=${s.id} | ${s.title} | diff=${s.difficulty} prob=${s.probability} value=${s.value_score} est_mo=${s.estimated_months} est_$=${s.estimated_monthly_revenue_usd}`
    )
    .join('\n')

  const horizonWeeks = weeksFromMonths(goalMonths)

  const prompt = `Build a Gantt-style revenue roadmap for this user.

Goals:
- Revenue target USD: ${goalRevenueUsd ?? 'not set'}
- Time horizon months: ${goalMonths ?? 'not set'} (${horizonWeeks} weeks)

${formatContextForPrompt(ctx)}

Streams to schedule (use exact stream_id UUIDs):
${streamBrief}

Rules:
- Order and overlap streams to maximize expected revenue within the horizon OR maximize revenue if no target.
- parallel_group: same number = run in parallel; increment when starting a new sequential phase.
- projected_cumulative_revenue_usd: one entry per week from week 1 to ${horizonWeeks} (cumulative USD).
- Set meets_revenue_goal and meets_time_goal honestly.

Return JSON only.`

  try {
    const result = await generateText({
      model: defaultOpenaiModel(),
      prompt,
      maxOutputTokens: 2400,
    })
    const { text } = result
    if (logCtx) {
      await logAfterVercelSdkCall({
        startMs,
        userId: logCtx.userId,
        module: 'revenue-streamer',
        action: 'roadmap',
        route: logCtx.route,
        model: resolveOpenAIModelId(),
        description: 'Gantt revenue roadmap',
        result,
      })
    }
    const jsonStart = text.indexOf('{')
    const jsonEnd = text.lastIndexOf('}')
    const parsed = roadmapSchema.parse(JSON.parse(text.slice(jsonStart, jsonEnd + 1)))
    if (parsed.projected_cumulative_revenue_usd.length < horizonWeeks) {
      const last =
        parsed.projected_cumulative_revenue_usd[
          parsed.projected_cumulative_revenue_usd.length - 1
        ] ?? 0
      while (parsed.projected_cumulative_revenue_usd.length < horizonWeeks) {
        parsed.projected_cumulative_revenue_usd.push(last)
      }
    }
    return parsed
  } catch {
    return fallback
  }
}
