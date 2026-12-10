import type { SupabaseClient } from '@supabase/supabase-js'
import type { z } from 'zod'
import type {
  RsDetailedPlan,
  RsRoadmap,
  RsSession,
  RsSessionListItem,
  RsStep,
  RsStream,
  RsStreamActionPlan,
  RsValueSummary,
} from './types'
import type { streamInputSchema } from './validate'

export const RS_MIGRATION_HINT =
  'Revenue Streamer tables are not in the database yet. Run supabase/migrations/107_revenue_streamer.sql.'

export function isMissingRsTable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  if (/violates foreign key constraint/i.test(message)) return false
  return (
    /relation ["']?revenue_streamer_/i.test(message) ||
    /Could not find the table ['"]public\.revenue_streamer_/i.test(message) ||
    /schema cache.*revenue_streamer_/i.test(message)
  )
}

type StreamInput = z.infer<typeof streamInputSchema>

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function asNullableNumber(value: unknown): number | null {
  if (value == null) return null
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function mapSession(row: Record<string, unknown>): RsSession {
  return {
    id: asString(row.id),
    user_id: asString(row.user_id),
    status: (asString(row.status) || 'write') as RsStep,
    stream_text: asString(row.stream_text),
    goal_revenue_usd: asNullableNumber(row.goal_revenue_usd),
    goal_months:
      row.goal_months == null ? null : typeof row.goal_months === 'number' ? row.goal_months : null,
    recommended_stream_id: asNullableString(row.recommended_stream_id),
    roadmap: (row.roadmap as RsRoadmap | null) ?? null,
    detailed_plan: (row.detailed_plan as RsDetailedPlan | null) ?? null,
    plan_committed_at: asNullableString(row.plan_committed_at),
    conclusion: asNullableString(row.conclusion),
    value_summary: (row.value_summary as RsValueSummary | null) ?? null,
    context_snapshot: (row.context_snapshot as Record<string, unknown> | null) ?? null,
    started_at: asString(row.started_at),
    completed_at: asNullableString(row.completed_at),
    minutes_spent: row.minutes_spent == null ? null : asNumber(row.minutes_spent),
    created_at: asString(row.created_at),
    updated_at: asString(row.updated_at),
  }
}

export function mapStream(row: Record<string, unknown>): RsStream {
  return {
    id: asString(row.id),
    session_id: asString(row.session_id),
    title: asString(row.title),
    description: asString(row.description),
    kind: (asString(row.kind) || 'service') as RsStream['kind'],
    source: (asString(row.source) || 'user') as RsStream['source'],
    parent_stream_id: asNullableString(row.parent_stream_id),
    difficulty: asNumber(row.difficulty, 5),
    probability: asNumber(row.probability, 5),
    value_score: asNumber(row.value_score, 5),
    estimated_months: asNullableNumber(row.estimated_months),
    estimated_monthly_revenue_usd: asNullableNumber(row.estimated_monthly_revenue_usd),
    rationale: asString(row.rationale),
    action_plan: (row.action_plan as RsStreamActionPlan | null) ?? null,
    selected: Boolean(row.selected),
    included_in_plan: row.included_in_plan == null ? true : Boolean(row.included_in_plan),
    sort_order: asNumber(row.sort_order),
    gantt_start_week: row.gantt_start_week == null ? null : asNumber(row.gantt_start_week),
    gantt_duration_weeks:
      row.gantt_duration_weeks == null ? null : asNumber(row.gantt_duration_weeks),
    created_goal_id: asNullableString(row.created_goal_id),
    created_project_id: asNullableString(row.created_project_id),
  }
}

export async function createSession(supabase: SupabaseClient, userId: string): Promise<RsSession> {
  const { data, error } = await supabase
    .from('revenue_streamer_sessions')
    .insert({ user_id: userId, status: 'write' })
    .select('*')
    .single()
  if (error || !data) throw new Error(error?.message || 'Failed to create session')
  return mapSession(data as Record<string, unknown>)
}

export async function loadExercise(
  supabase: SupabaseClient,
  userId: string,
  sessionId: string
): Promise<{ session: RsSession; streams: RsStream[] } | null> {
  const { data: sessionRow, error } = await supabase
    .from('revenue_streamer_sessions')
    .select('*')
    .eq('user_id', userId)
    .eq('id', sessionId)
    .maybeSingle()
  if (error || !sessionRow) return null

  const { data: streamRows } = await supabase
    .from('revenue_streamer_streams')
    .select('*')
    .eq('user_id', userId)
    .eq('session_id', sessionId)
    .order('sort_order', { ascending: true })

  return {
    session: mapSession(sessionRow as Record<string, unknown>),
    streams: (streamRows ?? []).map((r) => mapStream(r as Record<string, unknown>)),
  }
}

export async function loadLatestSession(
  supabase: SupabaseClient,
  userId: string
): Promise<RsSessionListItem | null> {
  const { data } = await supabase
    .from('revenue_streamer_sessions')
    .select('id, status, started_at, completed_at, updated_at, minutes_spent, stream_text')
    .eq('user_id', userId)
    .is('completed_at', null)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!data) return null

  const { count } = await supabase
    .from('revenue_streamer_streams')
    .select('id', { count: 'exact', head: true })
    .eq('session_id', data.id)

  const preview = String(data.stream_text || '')
    .trim()
    .slice(0, 120)
  return {
    id: data.id as string,
    status: (data.status as RsStep) || 'write',
    started_at: String(data.started_at),
    completed_at: (data.completed_at as string | null) ?? null,
    updated_at: String(data.updated_at),
    minutes_spent: data.minutes_spent == null ? null : Number(data.minutes_spent),
    streams_count: count ?? 0,
    preview: preview || 'New revenue mapping session',
  }
}

export async function loadSessionList(
  supabase: SupabaseClient,
  userId: string,
  limit = 12
): Promise<RsSessionListItem[]> {
  const { data: rows } = await supabase
    .from('revenue_streamer_sessions')
    .select('id, status, started_at, completed_at, updated_at, minutes_spent, stream_text')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(limit)
  if (!rows?.length) return []

  const ids = rows.map((r) => r.id as string)
  const { data: streamRows } = await supabase
    .from('revenue_streamer_streams')
    .select('session_id')
    .eq('user_id', userId)
    .in('session_id', ids)

  const counts = new Map<string, number>()
  for (const row of streamRows ?? []) {
    const sid = row.session_id as string
    counts.set(sid, (counts.get(sid) ?? 0) + 1)
  }

  return rows.map((row) => {
    const preview = String(row.stream_text || '')
      .trim()
      .slice(0, 120)
    return {
      id: row.id as string,
      status: (row.status as RsStep) || 'write',
      started_at: String(row.started_at),
      completed_at: (row.completed_at as string | null) ?? null,
      updated_at: String(row.updated_at),
      minutes_spent: row.minutes_spent == null ? null : Number(row.minutes_spent),
      streams_count: counts.get(row.id as string) ?? 0,
      preview: preview || 'New revenue mapping session',
    }
  })
}

export async function replaceStreams(
  supabase: SupabaseClient,
  userId: string,
  sessionId: string,
  streams: StreamInput[]
): Promise<RsStream[]> {
  const { error: delError } = await supabase
    .from('revenue_streamer_streams')
    .delete()
    .eq('user_id', userId)
    .eq('session_id', sessionId)
  if (delError) throw new Error(delError.message)

  if (streams.length === 0) return []

  const payload = streams.map((s, index) => ({
    id: s.id,
    session_id: sessionId,
    user_id: userId,
    title: s.title.slice(0, 400),
    description: s.description.slice(0, 3000),
    kind: s.kind,
    source: s.source,
    parent_stream_id: s.parent_stream_id ?? null,
    difficulty: s.difficulty,
    probability: s.probability,
    value_score: s.value_score,
    estimated_months: s.estimated_months ?? null,
    estimated_monthly_revenue_usd: s.estimated_monthly_revenue_usd ?? null,
    rationale: s.rationale.slice(0, 2000),
    selected: s.selected ?? true,
    included_in_plan: s.included_in_plan ?? true,
    sort_order: s.sort_order ?? index,
    gantt_start_week: s.gantt_start_week ?? null,
    gantt_duration_weeks: s.gantt_duration_weeks ?? null,
  }))

  const { data, error } = await supabase
    .from('revenue_streamer_streams')
    .insert(payload)
    .select('*')
  if (error) throw new Error(error.message)
  return (data ?? []).map((r) => mapStream(r as Record<string, unknown>))
}

export async function updateSessionFields(
  supabase: SupabaseClient,
  userId: string,
  sessionId: string,
  fields: Partial<{
    status: RsStep
    stream_text: string
    goal_revenue_usd: number | null
    goal_months: number | null
    recommended_stream_id: string | null
    roadmap: RsRoadmap | null
    detailed_plan: RsDetailedPlan | null
    plan_committed_at: string | null
    conclusion: string | null
    value_summary: RsValueSummary | null
    context_snapshot: Record<string, unknown> | null
    completed_at: string | null
    minutes_spent: number | null
  }>
): Promise<RsSession> {
  const { data, error } = await supabase
    .from('revenue_streamer_sessions')
    .update(fields)
    .eq('id', sessionId)
    .eq('user_id', userId)
    .select('*')
    .single()
  if (error || !data) throw new Error(error?.message || 'Failed to update session')
  return mapSession(data as Record<string, unknown>)
}

export async function updateStreamActionPlan(
  supabase: SupabaseClient,
  userId: string,
  streamId: string,
  plan: RsStreamActionPlan
): Promise<void> {
  const { error } = await supabase
    .from('revenue_streamer_streams')
    .update({ action_plan: plan })
    .eq('id', streamId)
    .eq('user_id', userId)
  if (error) throw new Error(error.message)
}

export async function patchStreams(
  supabase: SupabaseClient,
  userId: string,
  streams: Partial<RsStream> & { id: string }[]
): Promise<void> {
  for (const stream of streams) {
    const { id, ...rest } = stream
    const { error } = await supabase
      .from('revenue_streamer_streams')
      .update(rest)
      .eq('id', id)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
  }
}
