import type { SupabaseClient } from '@supabase/supabase-js'
import { ZodError } from 'zod'
import { NextResponse } from 'next/server'
import type {
  RsDetailedPlan,
  RsRoadmap,
  RsSession,
  RsSessionListItem,
  RsStep,
  RsStream,
  RsStreamActionPlan,
  RsValueSummary,
  RsExercisePayload,
} from './types'

export const RS_MIGRATION_HINT =
  'Revenue Streamer database setup is incomplete. Apply migrations 107_revenue_streamer.sql and 20261216002001_revenue_streamer_consistency.sql.'

export function isMissingRsTable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  if (/violates foreign key constraint/i.test(message)) return false
  return (
    /relation ["']?revenue_streamer_/i.test(message) ||
    /Could not find the table ['"]public\.revenue_streamer_/i.test(message) ||
    /column .*revenue_streamer_sessions\.revision does not exist/i.test(message) ||
    /schema cache.*revenue_streamer_|(save|commit)_revenue_streamer_exercise.*schema cache/i.test(
      message
    )
  )
}

export class RsRequestError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

export function rsErrorResponse(error: unknown, fallback: string) {
  if (error instanceof RsRequestError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
  if (error instanceof ZodError || error instanceof SyntaxError) {
    return NextResponse.json({ error: 'Invalid Revenue Streamer request' }, { status: 400 })
  }
  const missing = isMissingRsTable(error)
  if (!missing) console.error(fallback, error)
  return NextResponse.json(
    { error: missing ? RS_MIGRATION_HINT : fallback },
    { status: missing ? 409 : 500 }
  )
}

export function checkRevision(session: RsSession, expected?: number) {
  if (expected !== undefined && session.revision !== expected) {
    throw new RsRequestError('This session changed. Reload it and try again.', 409)
  }
}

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
    revision: asNumber(row.revision),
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
    .select(
      '*, revision_guard:revision, streams:revenue_streamer_streams!revenue_streamer_streams_session_id_fkey(*)'
    )
    .eq('user_id', userId)
    .eq('id', sessionId)
    .eq('streams.user_id', userId)
    .order('sort_order', { referencedTable: 'streams', ascending: true })
    .order('id', { referencedTable: 'streams', ascending: true })
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!sessionRow) return null

  return {
    session: mapSession(sessionRow as Record<string, unknown>),
    streams: sessionRow.streams.map(mapStream),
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

export type RsSessionFields = Partial<
  Pick<
    RsSession,
    | 'status'
    | 'stream_text'
    | 'goal_revenue_usd'
    | 'goal_months'
    | 'recommended_stream_id'
    | 'roadmap'
    | 'detailed_plan'
    | 'context_snapshot'
    | 'completed_at'
    | 'minutes_spent'
  >
>

export function throwRsWriteError(error: { code?: string; message: string }) {
  if (error.code === 'PT404' || error.code === 'PT409' || error.code === 'PT400') {
    throw new RsRequestError(error.message, Number(error.code.slice(2)))
  }
  throw new Error(error.message)
}

export async function saveExercise(
  supabase: SupabaseClient,
  session: RsSession,
  fields: RsSessionFields,
  streams: Array<Partial<RsStream> & { id: string }> = [],
  remove: string[] = [],
  archive = false
): Promise<RsExercisePayload> {
  const { data, error } = await supabase.rpc('save_revenue_streamer_exercise', {
    p_session_id: session.id,
    p_revision: session.revision,
    p_fields: fields,
    p_streams: streams,
    p_remove: remove,
    p_archive: archive,
  })
  if (error) throwRsWriteError(error)
  return { session: mapSession(data.session), streams: data.streams.map(mapStream) }
}
