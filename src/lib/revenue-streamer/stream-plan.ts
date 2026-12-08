import 'server-only'

import { generateText } from 'ai'
import { z } from 'zod'
import { defaultOpenaiModel } from '@/lib/ai/default-openai-model'
import type { RsLifeContext, RsStream, RsStreamActionPlan } from './types'
import { formatContextForPrompt } from './context'

const planSchema = z.object({
  summary: z.string().max(2500),
  steps: z
    .array(
      z.object({
        title: z.string().max(200),
        description: z.string().max(1200),
        effort_days: z.number().min(0).max(365),
      })
    )
    .min(3)
    .max(20),
  barriers: z.array(z.string().max(400)).max(10),
  leverage: z.array(z.string().max(400)).max(10),
})

function fallbackPlan(stream: RsStream, ctx: RsLifeContext): RsStreamActionPlan {
  const skillHint = ctx.skills[0] ? ` using your ${ctx.skills[0]} skill` : ''
  return {
    summary: `A practical path to launch "${stream.title}"${skillHint}, aligned with what you already named in your revenue stream.`,
    steps: [
      {
        title: 'Define the offer',
        description: `Write a one-page offer for ${stream.title}: who it is for, outcome, price, and delivery format.`,
        effort_days: 2,
      },
      {
        title: 'Validate demand',
        description:
          'Talk to 5 people who match the buyer profile. Ask what they would pay and what would make them say yes.',
        effort_days: 5,
      },
      {
        title: 'Minimum viable delivery',
        description:
          'Deliver once manually to one paying or committed client to learn fulfillment time and objections.',
        effort_days: 10,
      },
      {
        title: 'Systemize outreach',
        description:
          'Create a repeatable weekly outreach or publishing rhythm tied to channels you already use.',
        effort_days: 7,
      },
      {
        title: 'Measure and iterate',
        description:
          'Track leads, conversions, and hours spent. Double down on the channel with the best revenue per hour.',
        effort_days: 14,
      },
    ],
    barriers: [
      stream.rationale || 'Time and focus competing with other commitments',
      stream.difficulty >= 7
        ? 'Steep learning curve for this stream'
        : 'Consistency until traction',
    ],
    leverage: [
      ...ctx.strengths.slice(0, 2).map((s) => `Existing strength: ${s}`),
      ...(ctx.projects[0] ? [`Related project: ${ctx.projects[0].title}`] : []),
    ],
  }
}

export async function generateStreamActionPlan(
  stream: RsStream,
  streamText: string,
  ctx: RsLifeContext
): Promise<RsStreamActionPlan> {
  const fallback = fallbackPlan(stream, ctx)
  if (!process.env.OPENAI_API_KEY?.trim()) return fallback

  const prompt = `Create a specific action plan for this revenue stream for THIS user.

${formatContextForPrompt(ctx)}

Original stream-of-consciousness (for context):
"""
${streamText.slice(0, 12000)}
"""

FOCUS STREAM:
Title: ${stream.title}
Description: ${stream.description}
Kind: ${stream.kind}
Difficulty (for user): ${stream.difficulty}/10
Probability: ${stream.probability}/10
Value: ${stream.value_score}/10
Rationale: ${stream.rationale}

Return JSON only: summary, steps (title, description, effort_days), barriers, leverage (what they already have that helps).

Keep steps ordered and achievable. Reference their actual goals/projects when relevant.`

  try {
    const { text } = await generateText({
      model: defaultOpenaiModel(),
      prompt,
      temperature: 0.4,
    })
    const jsonStart = text.indexOf('{')
    const jsonEnd = text.lastIndexOf('}')
    return planSchema.parse(JSON.parse(text.slice(jsonStart, jsonEnd + 1)))
  } catch {
    return fallback
  }
}
