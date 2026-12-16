import 'server-only'

import { generateText } from 'ai'
import { z } from 'zod'
import { defaultOpenaiModel } from '@/lib/ai/default-openai-model'
import { logAfterVercelSdkCall } from '@/lib/ai/usage-logger'
import { resolveOpenAIModelId } from '@/lib/ai/openai-model-id'
import type { RsDetailedPlan, RsLifeContext, RsRoadmap, RsSession, RsStream } from './types'
import { formatContextForPrompt } from './context'

const detailSchema = z.object({
  title: z.string().max(200),
  executive_summary: z.string().max(4000),
  actions: z
    .array(
      z.object({
        title: z.string().max(200),
        description: z.string().max(1500),
        due_week: z.number().int().min(1),
        stream_id: z.string().uuid(),
      })
    )
    .min(1)
    .max(80),
})

function fallbackDetailedPlan(
  session: RsSession,
  streams: RsStream[],
  roadmap: RsRoadmap | null
): RsDetailedPlan {
  const actions = streams.flatMap((s) => {
    const seg = roadmap?.segments.find((x) => x.stream_id === s.id)
    const baseWeek = seg?.start_week ?? 1
    const steps = s.action_plan?.steps.length
      ? s.action_plan.steps
      : [
          {
            title: 'Validate the first paid offer',
            description: `Define a small first offer for ${s.title}, then test willingness to pay with likely customers.`,
            effort_days: 1,
          },
        ]
    return steps.map((step, i) => ({
      title: step.title,
      description: step.description,
      due_week: baseWeek + Math.max(1, Math.floor(step.effort_days / 7)) + i,
      stream_id: s.id,
    }))
  })

  // Give every included stream one action before allocating extra fallback steps.
  const firstActions = new Map<string, RsDetailedPlan['actions'][number]>()
  for (const action of actions) {
    if (!firstActions.has(action.stream_id)) firstActions.set(action.stream_id, action)
  }
  return {
    title: 'Revenue Streamer Action Plan',
    executive_summary: `Plan covering ${streams.length} revenue stream(s) from your Revenue Streamer session.${session.goal_revenue_usd ? ` Target: $${session.goal_revenue_usd.toLocaleString()} in ${session.goal_months ?? '?'} months.` : ''}`,
    actions: [
      ...firstActions.values(),
      ...actions.filter((a) => firstActions.get(a.stream_id) !== a),
    ].slice(0, 80),
    generated_at: new Date().toISOString(),
  }
}

export async function generateDetailedPlan(
  session: RsSession,
  streams: RsStream[],
  ctx: RsLifeContext,
  roadmap: RsRoadmap | null,
  logCtx?: { userId: string; route: string }
): Promise<RsDetailedPlan> {
  const fallback = fallbackDetailedPlan(session, streams, roadmap)
  if (!process.env.OPENAI_API_KEY?.trim()) return fallback
  const startMs = Date.now()

  const streamBlock = streams
    .map((s) => {
      const plan = s.action_plan
      const seg = roadmap?.segments.find((x) => x.stream_id === s.id)
      return `## ${s.id}: ${s.title.slice(0, 100)}
${s.description.slice(0, 120)}
${seg ? `Start week ${seg.start_week + 1}; setup ${seg.duration_weeks} weeks. ` : ''}${plan?.summary.slice(0, 90) ?? ''}`
    })
    .join('\n\n')

  const prompt = `Write a consolidated execution plan (actions for LifeStacks tasks) for the selected revenue streams.

${formatContextForPrompt(ctx)}

Session goals: revenue $${session.goal_revenue_usd ?? 'n/a'}, months ${session.goal_months ?? 'n/a'}
Roadmap notes: ${roadmap?.notes ?? 'n/a'}

Streams included:
${streamBlock}

Return JSON: title, executive_summary, actions[] with due_week aligned to roadmap if possible.
Include at least one action for each stream. Each action must reference its stream_id UUID exactly.`

  try {
    const result = await generateText({
      model: defaultOpenaiModel(),
      prompt,
      maxOutputTokens: 3600,
    })
    const { text } = result
    if (logCtx) {
      await logAfterVercelSdkCall({
        startMs,
        userId: logCtx.userId,
        module: 'revenue-streamer',
        action: 'detailed-plan',
        route: logCtx.route,
        model: resolveOpenAIModelId(),
        description: 'Consolidated Revenue Streamer execution plan',
        result,
      })
    }
    const jsonStart = text.indexOf('{')
    const jsonEnd = text.lastIndexOf('}')
    const parsed = detailSchema.parse(JSON.parse(text.slice(jsonStart, jsonEnd + 1)))
    const allowed = new Set(streams.map((s) => s.id))
    const actions = parsed.actions.filter((a) => allowed.has(a.stream_id) && a.title.trim())
    const covered = new Set(actions.map((a) => a.stream_id))
    const additions = new Map<string, RsDetailedPlan['actions'][number]>()
    for (const a of fallback.actions) {
      if (!covered.has(a.stream_id) && !additions.has(a.stream_id)) additions.set(a.stream_id, a)
    }
    const first = new Map<string, RsDetailedPlan['actions'][number]>()
    for (const action of actions) {
      if (!first.has(action.stream_id)) first.set(action.stream_id, action)
    }
    return {
      ...parsed,
      actions: [
        ...first.values(),
        ...additions.values(),
        ...actions.filter((a) => first.get(a.stream_id) !== a),
      ].slice(0, 80),
      generated_at: new Date().toISOString(),
    }
  } catch {
    return fallback
  }
}
