import 'server-only'

import { generateText } from 'ai'
import { z } from 'zod'
import { defaultOpenaiModel } from '@/lib/ai/default-openai-model'
import { compareActionsByPriority } from './prioritize'
import type {
  FtaAction,
  FtaActionKind,
  FtaAlignmentType,
  FtaFear,
  FtaLifeContextGoal,
  FtaLifeContextProject,
  FtaSuggestion,
} from './types'

const suggestionSchema = z.object({
  suggestions: z
    .array(
      z.object({
        action_id: z.string(),
        kind: z.enum(['task', 'project', 'fire', 'skip']),
        existing_project_id: z.string().nullable(),
        existing_project_title: z.string().nullable(),
        suggested_project_title: z.string().nullable(),
        alignment_type: z.enum(['aligns', 'gap', 'unrelated']),
        aligned_goal_id: z.string().nullable(),
        aligned_goal_title: z.string().nullable(),
        alignment_note: z.string(),
      })
    )
    .min(1),
})

function overlapScore(left: string, right: string): number {
  const words = left
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 3)
  if (words.length === 0) return 0
  const hay = right.toLowerCase()
  return words.filter((word) => hay.includes(word)).length
}

function bestMatch<T extends { id: string; title: string }>(text: string, items: T[]): T | null {
  let winner: T | null = null
  let best = 0
  for (const item of items) {
    const score = overlapScore(text, item.title)
    if (score > best) {
      best = score
      winner = item
    }
  }
  return best >= 1 ? winner : null
}

function heuristicKind(action: FtaAction, fear: FtaFear | undefined): FtaActionKind {
  const text = `${action.title} ${action.notes}`.toLowerCase()
  if (action.negative_impact >= 8 || (fear?.severity ?? 0) >= 8) {
    if (
      /urgent|emergency|crisis|now|today|immediate|broke|safety|passport|visa|deadline/.test(text)
    ) {
      return 'fire'
    }
  }
  if (
    /plan|build|launch|system|strategy|project|book|website|business|offer/.test(text) ||
    action.title.length > 70
  ) {
    return 'project'
  }
  return 'task'
}

export function buildFallbackSuggestions(
  fears: FtaFear[],
  actions: FtaAction[],
  goals: FtaLifeContextGoal[],
  projects: FtaLifeContextProject[]
): FtaSuggestion[] {
  const fearById = new Map(fears.map((fear) => [fear.id, fear]))
  return [...actions].sort(compareActionsByPriority).map((action) => {
    const fear = fearById.get(action.fear_id)
    const matchText = `${action.title} ${fear?.title ?? ''}`
    const goal = bestMatch(matchText, goals)
    const project = bestMatch(matchText, projects)
    const kind = heuristicKind(action, fear)
    return {
      action_id: action.id,
      kind,
      existing_project_id: project?.id ?? null,
      existing_project_title: project?.title ?? null,
      suggested_project_title: kind === 'project' && !project ? action.title.slice(0, 80) : null,
      alignment_type: goal ? 'aligns' : goals.length > 0 ? 'gap' : 'unrelated',
      aligned_goal_id: goal?.id ?? null,
      aligned_goal_title: goal?.title ?? null,
      alignment_note: goal
        ? `This action supports “${goal.title}.”`
        : goals.length > 0
          ? 'No current goal clearly covers this. That is useful: it shows a gap between what you fear and what you have already committed to.'
          : 'You have no active goals yet, so this action is a candidate for a new commitment.',
    }
  })
}

export async function suggestActionPlacements(input: {
  fears: FtaFear[]
  actions: FtaAction[]
  goals: FtaLifeContextGoal[]
  projects: FtaLifeContextProject[]
}): Promise<FtaSuggestion[]> {
  const fallback = buildFallbackSuggestions(input.fears, input.actions, input.goals, input.projects)
  if (input.actions.length === 0) return []
  if (!process.env.OPENAI_API_KEY?.trim()) return fallback

  const fearById = new Map(input.fears.map((fear) => [fear.id, fear]))
  const prompt = `You are placing a user's Fears to Action Method work onto their LifeStacks board.

RULES
- Use only the fears and actions they wrote. Do not invent new ones.
- kind:
  - "fire" = urgent, already costing time/money/safety, or a realistic emergency they should handle soon
  - "project" = multi-step work that needs its own container
  - "task" = one concrete next step they can do
  - "skip" = already handled, not controllable, or too vague to place
- Match existing_project_id only from the provided project list. If none match, use null and optionally suggested_project_title.
- Match aligned_goal_id only from the provided goal list.
- alignment_type:
  - "aligns" if the action clearly serves an existing goal
  - "gap" if it matters and no current goal covers it
  - "unrelated" if it is personal risk work that does not belong on the goal list
- alignment_note: one plain sentence. No drama.

EXISTING GOALS:
${input.goals.map((goal) => `- ${goal.id}: ${goal.title} (${goal.goal_type})`).join('\n') || 'None'}

EXISTING PROJECTS:
${input.projects.map((project) => `- ${project.id}: ${project.title}`).join('\n') || 'None'}

FEARS AND ACTIONS:
${[...input.actions]
  .sort(compareActionsByPriority)
  .map((action) => {
    const fear = fearById.get(action.fear_id)
    return `- action_id=${action.id}
  fear: ${fear?.title ?? ''}
  severity: ${fear?.severity ?? action.negative_impact}
  worst: ${fear?.worst_case || 'n/a'}
  best: ${fear?.best_case || 'n/a'}
  action: ${action.title}
  notes: ${action.notes || 'n/a'}
  negative_impact: ${action.negative_impact}
  positive_impact: ${action.positive_impact}
  priority_score: ${action.priority_score}`
  })
  .join('\n')}

Return ONLY valid JSON:
{"suggestions":[{
  "action_id":"uuid",
  "kind":"task",
  "existing_project_id":null,
  "existing_project_title":null,
  "suggested_project_title":null,
  "alignment_type":"aligns",
  "aligned_goal_id":null,
  "aligned_goal_title":null,
  "alignment_note":"..."
}]}`

  try {
    const { text } = await generateText({
      model: defaultOpenaiModel(),
      messages: [
        { role: 'system', content: 'Return only valid JSON. No markdown fences.' },
        { role: 'user', content: prompt },
      ],
    })
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    const parsed = suggestionSchema.parse(
      JSON.parse(start >= 0 ? text.slice(start, end + 1) : text)
    )
    const validGoalIds = new Set(input.goals.map((goal) => goal.id))
    const validProjectIds = new Set(input.projects.map((project) => project.id))
    const validActionIds = new Set(input.actions.map((action) => action.id))
    const byId = new Map(parsed.suggestions.map((suggestion) => [suggestion.action_id, suggestion]))

    return fallback.map((item) => {
      const raw = byId.get(item.action_id)
      if (!raw || !validActionIds.has(raw.action_id)) return item
      const goalId =
        raw.aligned_goal_id && validGoalIds.has(raw.aligned_goal_id) ? raw.aligned_goal_id : null
      const projectId =
        raw.existing_project_id && validProjectIds.has(raw.existing_project_id)
          ? raw.existing_project_id
          : null
      const goalTitle = goalId
        ? (input.goals.find((goal) => goal.id === goalId)?.title ?? raw.aligned_goal_title)
        : null
      const projectTitle = projectId
        ? (input.projects.find((project) => project.id === projectId)?.title ??
          raw.existing_project_title)
        : null
      return {
        action_id: item.action_id,
        kind: raw.kind,
        existing_project_id: projectId,
        existing_project_title: projectTitle,
        suggested_project_title: projectId ? null : raw.suggested_project_title,
        alignment_type: raw.alignment_type as FtaAlignmentType,
        aligned_goal_id: goalId,
        aligned_goal_title: goalTitle,
        alignment_note: raw.alignment_note.slice(0, 600),
      }
    })
  } catch {
    return fallback
  }
}
