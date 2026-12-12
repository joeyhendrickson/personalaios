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
    .min(5)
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
    const steps = s.action_plan?.steps ?? []
    return steps.map((step, i) => ({
      title: step.title,
      description: step.description,
      due_week: baseWeek + Math.max(1, Math.floor(step.effort_days / 7)) + i,
      stream_id: s.id,
    }))
  })

  return {
    title: 'Revenue Streamer Action Plan',
    executive_summary: `Plan covering ${streams.length} revenue stream(s) from your Revenue Streamer session.${session.goal_revenue_usd ? ` Target: $${session.goal_revenue_usd.toLocaleString()} in ${session.goal_months ?? '?'} months.` : ''}`,
    actions: actions.slice(0, 60),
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
      return `## ${s.id}: ${s.title}
${s.description}
Plan summary: ${plan?.summary ?? '(generate)'}
Steps: ${(plan?.steps ?? []).map((st) => st.title).join('; ') || 'TBD'}`
    })
    .join('\n\n')

  const prompt = `Write a consolidated execution plan (actions for LifeStacks tasks) for the selected revenue streams.

${formatContextForPrompt(ctx)}

Session goals: revenue $${session.goal_revenue_usd ?? 'n/a'}, months ${session.goal_months ?? 'n/a'}
Roadmap notes: ${roadmap?.notes ?? 'n/a'}

Streams included:
${streamBlock}

Return JSON: title, executive_summary, actions[] with due_week aligned to roadmap if possible.
Each action must reference stream_id UUID exactly.`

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
    return {
      ...parsed,
      generated_at: new Date().toISOString(),
    }
  } catch {
    return fallback
  }
}
