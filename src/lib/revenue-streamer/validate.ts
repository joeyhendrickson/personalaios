import { z } from 'zod'
import { RS_SCENARIOS } from './types'

const score = z.number().int().min(1).max(10)
const revision = z.number().int().nonnegative().optional()

export const streamInputSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(400),
  description: z.string().max(3000).default(''),
  kind: z.enum(['product', 'service', 'existing', 'branch']).default('service'),
  source: z.enum(['user', 'ai_branch']).default('user'),
  parent_stream_id: z.string().uuid().nullable().optional(),
  difficulty: score,
  probability: score,
  value_score: score,
  estimated_months: z.number().min(0).max(120).nullable().optional(),
  estimated_monthly_revenue_usd: z.number().min(0).max(1_000_000_000).nullable().optional(),
  rationale: z.string().max(2000).default(''),
  selected: z.boolean().optional(),
  included_in_plan: z.boolean().optional(),
  sort_order: z.number().int().min(0).default(0),
  gantt_start_week: z.number().int().min(0).nullable().optional(),
  gantt_duration_weeks: z.number().int().min(0).nullable().optional(),
})

export const saveSessionSchema = z.object({
  sessionId: z.string().uuid().optional(),
  expectedRevision: revision,
  startNew: z.boolean().optional(),
  /** Persist current session (sets completed_at) and open a new draft session. */
  archiveSession: z.boolean().optional(),
  /** Load a past session back into the editor (clears completed_at). */
  reopenSession: z.boolean().optional(),
  minutesSpent: z.number().min(0).max(10_000).nullable().optional(),
  status: z.enum(['write', 'streams', 'goals', 'plan', 'complete']).optional(),
  streamText: z.string().max(50000).optional(),
  goalRevenueUsd: z.number().min(0).max(1_000_000_000).nullable().optional(),
  goalMonths: z.number().int().min(1).max(120).nullable().optional(),
  streams: z.array(streamInputSchema).max(60).optional(),
  removeStreamIds: z.array(z.string().uuid()).max(60).optional(),
})

export const analyzeSchema = z.object({
  sessionId: z.string().uuid(),
  expectedRevision: revision,
  streamText: z.string().trim().min(40).max(50000),
  /** When true, skip session cache and call the model again. */
  forceRefresh: z.boolean().optional(),
})

export const streamPlanSchema = z.object({
  sessionId: z.string().uuid(),
  streamId: z.string().uuid(),
  expectedRevision: revision,
  forceRefresh: z.boolean().optional(),
})

export const roadmapSchema = z.object({
  sessionId: z.string().uuid(),
  expectedRevision: revision,
  goalRevenueUsd: z.number().min(0).max(1_000_000_000).nullable().optional(),
  goalMonths: z.number().int().min(1).max(120).nullable().optional(),
  streamIds: z.array(z.string().uuid()).min(1).max(60),
  scenario: z.enum(RS_SCENARIOS).default('best-fit'),
  parallelSetups: z.union([z.literal(1), z.literal(2)]).default(1),
})

export const detailedPlanSchema = z.object({
  sessionId: z.string().uuid(),
  expectedRevision: revision,
  streamIds: z.array(z.string().uuid()).min(1).max(60).optional(),
  forceRefresh: z.boolean().optional(),
})

export const commitSchema = z.object({
  sessionId: z.string().uuid(),
  expectedRevision: revision,
  createRevenueGoal: z.boolean().optional(),
})
