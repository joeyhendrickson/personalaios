import 'server-only'

import { generateText } from 'ai'
import { z } from 'zod'
import { defaultOpenaiModel } from '@/lib/ai/default-openai-model'
import { logAfterVercelSdkCall } from '@/lib/ai/usage-logger'
import { resolveOpenAIModelId } from '@/lib/ai/openai-model-id'
import type { RsLifeContext, RsStream, RsStreamActionPlan } from './types'
import { formatContextForPrompt } from './context'

const planSchema = z.object({
  summary: z.string().max(220),
  steps: z
    .array(
      z.object({
        title: z.string().max(80),
        description: z.string().max(140),
        effort_days: z.number().min(0).max(90),
      })
    )
    .min(2)
    .max(4),
  barriers: z.array(z.string().max(120)).max(2),
  leverage: z.array(z.string().max(120)).max(2),
})

export function compactStreamActionPlan(plan: RsStreamActionPlan): RsStreamActionPlan {
  return {
    summary: plan.summary.replace(/\s+/g, ' ').trim().slice(0, 200),
    steps: plan.steps.slice(0, 4).map((step) => ({
      title: step.title.trim().slice(0, 80),
      description: step.description.replace(/\s+/g, ' ').trim().slice(0, 120),
      effort_days: Math.min(90, Math.max(0, step.effort_days)),
    })),
    barriers: plan.barriers.map((b) => b.slice(0, 120)).slice(0, 2),
    leverage: plan.leverage.map((l) => l.slice(0, 120)).slice(0, 2),
  }
}

function fallbackPlan(stream: RsStream, ctx: RsLifeContext): RsStreamActionPlan {
  const skillHint = ctx.skills[0] ? ` using your ${ctx.skills[0]} skill` : ''
  return compactStreamActionPlan({
    summary: `Launch "${stream.title}"${skillHint} in small, testable steps.`,
    steps: [
      {
        title: 'Clarify offer',
        description: 'One sentence: who, outcome, price.',
        effort_days: 1,
      },
      {
        title: 'Test with 3 buyers',
        description: 'Short conversations; confirm willingness to pay.',
        effort_days: 3,
      },
      {
        title: 'Deliver once',
        description: 'One paid or committed delivery; note time and objections.',
        effort_days: 5,
      },
    ],
    barriers: [stream.difficulty >= 7 ? 'Higher skill ramp' : 'Staying consistent'],
    leverage: [
      ...(ctx.skills[0] ? [`Skill: ${ctx.skills[0]}`] : []),
      ...(ctx.strengths[0] ? [ctx.strengths[0]] : []),
    ],
  })
}

export async function generateStreamActionPlan(
  stream: RsStream,
  streamText: string,
  ctx: RsLifeContext,
  logCtx?: { userId: string; route: string }
): Promise<RsStreamActionPlan> {
  const fallback = fallbackPlan(stream, ctx)
  if (!process.env.OPENAI_API_KEY?.trim()) return fallback
  const startMs = Date.now()

  const prompt = `Create a MINIMAL action plan (not a playbook) for this revenue stream.

Rules:
- summary: 1 short sentence (max 25 words).
- steps: 2–4 steps only. title: short verb phrase. description: max 15 words. effort_days: realistic integer.
- barriers: 0–2 short phrases max.
- leverage: 0–2 short phrases max (skills/assets they already have).
No fluff, no sub-bullets, no marketing language.

${formatContextForPrompt(ctx)}

User context excerpt:
"""
${streamText.slice(0, 2500)}
"""

FOCUS STREAM: ${stream.title} — ${stream.description}

Return JSON only.`

  try {
    const result = await generateText({
      model: defaultOpenaiModel(),
      prompt,
      maxOutputTokens: 900,
    })
    const { text } = result
    if (logCtx) {
      await logAfterVercelSdkCall({
        startMs,
        userId: logCtx.userId,
        module: 'revenue-streamer',
        action: 'stream-plan',
        route: logCtx.route,
        model: resolveOpenAIModelId(),
        description: `Action plan for stream "${stream.title}"`,
        result,
      })
    }
    const jsonStart = text.indexOf('{')
    const jsonEnd = text.lastIndexOf('}')
    const parsed = planSchema.parse(JSON.parse(text.slice(jsonStart, jsonEnd + 1)))
    return compactStreamActionPlan(parsed)
  } catch {
    return fallback
  }
}
