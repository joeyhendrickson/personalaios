import { z } from 'zod'

const impact = z.number().int().min(1).max(10)

export const fearInputSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(400),
  severity: impact,
  worst_case: z.string().max(2000).default(''),
  best_case: z.string().max(2000).default(''),
  existing_coping: z.string().max(1000).default(''),
  sort_order: z.number().int().min(0).default(0),
})

export const actionInputSchema = z.object({
  id: z.string().uuid(),
  fear_id: z.string().uuid(),
  title: z.string().trim().min(1).max(400),
  notes: z.string().max(1500).default(''),
  kind: z.enum(['task', 'project', 'fire', 'skip']).default('task'),
  negative_impact: impact,
  positive_impact: impact,
  sort_order: z.number().int().min(0).default(0),
  aligned_goal_id: z.string().uuid().nullable().optional(),
  aligned_goal_title: z.string().max(255).nullable().optional(),
  alignment_type: z.enum(['aligns', 'gap', 'unrelated']).default('unrelated'),
  alignment_note: z.string().max(600).default(''),
  existing_project_id: z.string().uuid().nullable().optional(),
  existing_project_title: z.string().max(255).nullable().optional(),
  suggested_project_title: z.string().max(255).nullable().optional(),
  accepted: z.boolean().optional(),
})

export const saveExerciseSchema = z.object({
  sessionId: z.string().uuid().optional(),
  startNew: z.boolean().optional(),
  status: z
    .enum(['inventory', 'worst', 'best', 'actions', 'prioritize', 'convert', 'complete'])
    .optional(),
  fears: z.array(fearInputSchema).max(40).optional(),
  actions: z.array(actionInputSchema).max(80).optional(),
})

export const commitSchema = z.object({
  sessionId: z.string().uuid(),
  actionIds: z.array(z.string().uuid()).min(1).max(40),
})

export const sessionIdSchema = z.object({
  sessionId: z.string().uuid(),
})
