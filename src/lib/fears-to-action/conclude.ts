import 'server-only'

import { generateText } from 'ai'
import { defaultOpenaiModel } from '@/lib/ai/default-openai-model'
import { compareActionsByPriority } from './prioritize'
import type { FtaAction, FtaFear, FtaValueSummary } from './types'

function fallbackConclusion(input: {
  minutes: number
  fears: FtaFear[]
  actions: FtaAction[]
  summary: FtaValueSummary
  vision: string | null
}): string {
  const top = [...input.actions].sort(compareActionsByPriority).slice(0, 3)
  const topLine =
    top.length > 0
      ? `The time shows up as a short ranked list: ${top.map((action) => action.title).join('; ')}.`
      : 'The time shows up as a clearer inventory of what you were carrying.'
  const board =
    input.summary.tasks_added + input.summary.projects_created + input.summary.fires_added > 0
      ? ` You placed ${input.summary.tasks_added} task${input.summary.tasks_added === 1 ? '' : 's'}, ${input.summary.projects_created} project${input.summary.projects_created === 1 ? '' : 's'}, and ${input.summary.fires_added} fire${input.summary.fires_added === 1 ? '' : 's'} onto the board so the work is not only in this exercise.`
      : ' Keep the ranked list nearby the next time you choose what to work on.'
  const vision = input.vision
    ? ` That list is in service of the vision you already wrote down, not a second life plan.`
    : ''
  return `You spent ${input.minutes} minute${input.minutes === 1 ? '' : 's'} on ${input.fears.length} fear${input.fears.length === 1 ? '' : 's'} and ${input.actions.length} controllable action${input.actions.length === 1 ? '' : 's'}. ${topLine}${board}${vision}`
}

export async function composeExerciseConclusion(input: {
  minutes: number
  fears: FtaFear[]
  actions: FtaAction[]
  summary: FtaValueSummary
  vision: string | null
  projectTitles: string[]
}): Promise<string> {
  const fallback = fallbackConclusion(input)
  if (!process.env.OPENAI_API_KEY?.trim()) return fallback

  const top = [...input.actions].sort(compareActionsByPriority).slice(0, 8)
  const committed = input.actions.filter((action) => action.accepted)

  const prompt = `Write the closing note for a Fears to Action Method exercise.

TONE
- Connect the minutes they spent to the value of what they now have.
- Grounded and specific. Not clinical. Not dramatic. No pep talk.
- Do not moralize fear. Do not say they were brave unless they used that word.
- 120-180 words, 2 short paragraphs.

INCLUDE
- Exact time: ${input.minutes} minutes
- ${input.fears.length} fears inventoried, ${input.actions.length} actions ranked
- What they placed on the board: ${input.summary.tasks_added} tasks, ${input.summary.projects_created} projects, ${input.summary.fires_added} fires
- Goal alignment: ${input.summary.aligned_count} actions already serve a goal; ${input.summary.gap_count} show a gap
- If useful, mention risk management or a realistic fire without inflating it
- If a vision is provided, connect the work back to it in one clause — do not quote it in full

VISION (optional): ${input.vision || 'none'}
CURRENT PROJECTS: ${input.projectTitles.slice(0, 12).join('; ') || 'none'}
TOP ACTIONS:
${top.map((action) => `- ${action.title} (${action.kind}, score ${action.priority_score})`).join('\n')}
PLACED:
${committed.map((action) => `- ${action.title} → ${action.kind}`).join('\n') || 'none yet'}

Return plain text only.`

  try {
    const { text } = await generateText({
      model: defaultOpenaiModel(),
      messages: [
        {
          role: 'system',
          content:
            'Write a short, specific closing note. No markdown headings. No exclamation points.',
        },
        { role: 'user', content: prompt },
      ],
    })
    const cleaned = text.replace(/^["']|["']$/g, '').trim()
    return cleaned.length > 40 ? cleaned.slice(0, 1400) : fallback
  } catch {
    return fallback
  }
}
