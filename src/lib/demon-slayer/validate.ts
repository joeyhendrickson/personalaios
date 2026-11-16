import { z } from 'zod'
import { DS_STEPS, GAP_BEHAVIOR_IDS } from './types'

const phaseDataSchema = z
  .object({
    gap_behaviors: z.array(z.enum(GAP_BEHAVIOR_IDS)).optional(),
    gap_notes: z.string().max(4000).optional(),
    trigger_event: z.string().max(2000).optional(),
    trigger_emotion: z.string().max(500).optional(),
    replacement_behavior: z.string().max(2000).optional(),
    short_term_relief: z.string().max(2000).optional(),
    long_term_cost: z.string().max(2000).optional(),
    protected_fear: z.string().max(2000).optional(),
    sabotage_insight: z.string().max(2000).optional(),
    vision_refreshed: z.string().max(4000).optional(),
    recommit_habit_id: z.string().uuid().nullable().optional(),
    recommit_habit_title: z.string().max(500).optional(),
    recommit_action_title: z.string().max(500).optional(),
    created_task_id: z.string().uuid().nullable().optional(),
    seed_fear_for_fta: z.string().max(2000).optional(),
  })
  .partial()

export const saveSessionSchema = z.object({
  sessionId: z.string().uuid().optional(),
  startNew: z.boolean().optional(),
  status: z.enum(DS_STEPS).optional(),
  phaseData: phaseDataSchema.optional(),
  recommendations: z
    .array(
      z.object({
        module_id: z.string(),
        title: z.string(),
        reason: z.string(),
        href: z.string(),
        priority: z.number(),
      })
    )
    .optional(),
})

export const concludeSchema = z.object({
  sessionId: z.string().uuid(),
  createTask: z.boolean().optional(),
})
