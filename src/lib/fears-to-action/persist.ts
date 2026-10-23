import type { SupabaseClient } from '@supabase/supabase-js'

export const FTA_MIGRATION_HINT =
  'Fears to Action tables are not in the database yet. Run supabase/migrations/104_fears_to_action.sql.'

export function isMissingFtaTable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /fears_to_action|does not exist|schema cache/i.test(message)
}
import { actionPriorityScore } from './prioritize'
import type {
  FtaAction,
  FtaActionKind,
  FtaAlignmentType,
  FtaFear,
  FtaSession,
  FtaSessionListItem,
  FtaStep,
  FtaValueSummary,
} from './types'
import type { z } from 'zod'
import type { actionInputSchema, fearInputSchema } from './validate'

type FearInput = z.infer<typeof fearInputSchema>
type ActionInput = z.infer<typeof actionInputSchema>

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

export function mapSession(row: Record<string, unknown>): FtaSession {
  return {
    id: asString(row.id),
    user_id: asString(row.user_id),
    status: (asString(row.status) || 'inventory') as FtaStep,
    started_at: asString(row.started_at),
    completed_at: asNullableString(row.completed_at),
    minutes_spent: row.minutes_spent == null ? null : asNumber(row.minutes_spent),
    conclusion: asNullableString(row.conclusion),
    value_summary: (row.value_summary as FtaValueSummary | null) ?? null,
    created_at: asString(row.created_at),
    updated_at: asString(row.updated_at),
  }
}

export function mapFear(row: Record<string, unknown>): FtaFear {
  return {
    id: asString(row.id),
    session_id: asString(row.session_id),
    title: asString(row.title),
    severity: asNumber(row.severity, 5),
    worst_case: asString(row.worst_case),
    best_case: asString(row.best_case),
    existing_coping: asString(row.existing_coping),
    sort_order: asNumber(row.sort_order),
  }
}

export function mapAction(row: Record<string, unknown>): FtaAction {
  return {
    id: asString(row.id),
    fear_id: asString(row.fear_id),
    session_id: asString(row.session_id),
    title: asString(row.title),
    notes: asString(row.notes),
    kind: (asString(row.kind) || 'task') as FtaActionKind,
    negative_impact: asNumber(row.negative_impact, 5),
    positive_impact: asNumber(row.positive_impact, 5),
    priority_score: asNumber(row.priority_score),
    sort_order: asNumber(row.sort_order),
    aligned_goal_id: asNullableString(row.aligned_goal_id),
    aligned_goal_title: asNullableString(row.aligned_goal_title),
    alignment_type: (asString(row.alignment_type) || 'unrelated') as FtaAlignmentType,
    alignment_note: asString(row.alignment_note),
    existing_project_id: asNullableString(row.existing_project_id),
    existing_project_title: asNullableString(row.existing_project_title),
    suggested_project_title: asNullableString(row.suggested_project_title),
    accepted: Boolean(row.accepted),
    created_task_id: asNullableString(row.created_task_id),
    created_project_id: asNullableString(row.created_project_id),
  }
}

export async function loadExercise(
  supabase: SupabaseClient,
  userId: string,
  sessionId: string
): Promise<{ session: FtaSession; fears: FtaFear[]; actions: FtaAction[] } | null> {
  const { data: sessionRow, error: sessionError } = await supabase
    .from('fears_to_action_sessions')
    .select('*')
    .eq('user_id', userId)
    .eq('id', sessionId)
    .maybeSingle()

  if (sessionError || !sessionRow) return null

  const [{ data: fearRows }, { data: actionRows }] = await Promise.all([
    supabase
      .from('fears_to_action_fears')
      .select('*')
      .eq('user_id', userId)
      .eq('session_id', sessionId)
      .order('sort_order', { ascending: true }),
    supabase
      .from('fears_to_action_actions')
      .select('*')
      .eq('user_id', userId)
      .eq('session_id', sessionId)
      .order('sort_order', { ascending: true }),
  ])

  return {
    session: mapSession(sessionRow as Record<string, unknown>),
    fears: (fearRows || []).map((row) => mapFear(row as Record<string, unknown>)),
    actions: (actionRows || []).map((row) => mapAction(row as Record<string, unknown>)),
  }
}

export async function loadLatestSession(
  supabase: SupabaseClient,
  userId: string
): Promise<FtaSession | null> {
  const { data, error } = await supabase
    .from('fears_to_action_sessions')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    if (isMissingFtaTable(error.message)) throw new Error(FTA_MIGRATION_HINT)
    return null
  }
  if (!data) return null
  return mapSession(data as Record<string, unknown>)
}

export async function loadSessionList(
  supabase: SupabaseClient,
  userId: string
): Promise<FtaSessionListItem[]> {
  const { data: sessionRows, error } = await supabase
    .from('fears_to_action_sessions')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(40)

  if (error) {
    if (isMissingFtaTable(error.message)) throw new Error(FTA_MIGRATION_HINT)
    throw new Error(error.message)
  }

  const sessions = (sessionRows || []).map((row) => mapSession(row as Record<string, unknown>))
  if (sessions.length === 0) return []

  const ids = sessions.map((session) => session.id)
  const [{ data: fearRows }, { data: actionRows }] = await Promise.all([
    supabase
      .from('fears_to_action_fears')
      .select('session_id, title, sort_order')
      .eq('user_id', userId)
      .in('session_id', ids)
      .order('sort_order', { ascending: true }),
    supabase
      .from('fears_to_action_actions')
      .select('session_id')
      .eq('user_id', userId)
      .in('session_id', ids),
  ])

  const fearTitles = new Map<string, string[]>()
  const fearCounts = new Map<string, number>()
  for (const row of fearRows || []) {
    const sessionId = asString(row.session_id)
    if (!sessionId) continue
    fearCounts.set(sessionId, (fearCounts.get(sessionId) ?? 0) + 1)
    const title = asString(row.title).trim()
    if (!title) continue
    const list = fearTitles.get(sessionId) ?? []
    if (list.length < 2) list.push(title)
    fearTitles.set(sessionId, list)
  }

  const actionCounts = new Map<string, number>()
  for (const row of actionRows || []) {
    const sessionId = asString(row.session_id)
    actionCounts.set(sessionId, (actionCounts.get(sessionId) ?? 0) + 1)
  }

  return sessions.map((session) => {
    const titles = fearTitles.get(session.id) ?? []
    const fearsCount = fearCounts.get(session.id) ?? session.value_summary?.fears_count ?? 0
    const actionsCount = session.value_summary?.actions_count ?? actionCounts.get(session.id) ?? 0
    return {
      id: session.id,
      status: session.status,
      started_at: session.started_at,
      completed_at: session.completed_at,
      updated_at: session.updated_at,
      minutes_spent: session.minutes_spent,
      fears_count: fearsCount,
      actions_count: actionsCount,
      preview:
        titles.join(' · ') ||
        (session.status === 'complete' ? 'Completed inventory' : 'In progress'),
    }
  })
}

export async function createSession(supabase: SupabaseClient, userId: string): Promise<FtaSession> {
  const { data, error } = await supabase
    .from('fears_to_action_sessions')
    .insert({ user_id: userId, status: 'inventory' })
    .select('*')
    .single()

  if (error || !data) {
    if (error && isMissingFtaTable(error.message)) throw new Error(FTA_MIGRATION_HINT)
    throw new Error(error?.message || 'Failed to start exercise')
  }
  return mapSession(data as Record<string, unknown>)
}

export async function upsertExercise(
  supabase: SupabaseClient,
  userId: string,
  sessionId: string,
  status: FtaStep | undefined,
  fears: FearInput[] | undefined,
  actions: ActionInput[] | undefined
): Promise<{ session: FtaSession; fears: FtaFear[]; actions: FtaAction[] }> {
  if (status) {
    const { error } = await supabase
      .from('fears_to_action_sessions')
      .update({ status })
      .eq('id', sessionId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
  }

  if (fears) {
    const { data: existingFears, error: existingFearError } = await supabase
      .from('fears_to_action_fears')
      .select('id')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
    if (existingFearError) throw new Error(existingFearError.message)

    const keepFearIds = new Set(fears.map((fear) => fear.id))
    const dropFearIds = (existingFears || [])
      .map((row) => row.id as string)
      .filter((id) => !keepFearIds.has(id))
    if (dropFearIds.length > 0) {
      const { error } = await supabase
        .from('fears_to_action_fears')
        .delete()
        .eq('user_id', userId)
        .in('id', dropFearIds)
      if (error) throw new Error(error.message)
    }

    if (fears.length > 0) {
      const { error } = await supabase.from('fears_to_action_fears').upsert(
        fears.map((fear) => ({
          id: fear.id,
          session_id: sessionId,
          user_id: userId,
          title: fear.title,
          severity: fear.severity,
          worst_case: fear.worst_case,
          best_case: fear.best_case,
          existing_coping: fear.existing_coping,
          sort_order: fear.sort_order,
        })),
        { onConflict: 'id' }
      )
      if (error) throw new Error(error.message)
    }
  }

  if (actions) {
    const { data: existingActions, error: existingActionError } = await supabase
      .from('fears_to_action_actions')
      .select('id')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
    if (existingActionError) throw new Error(existingActionError.message)

    const keepActionIds = new Set(actions.map((action) => action.id))
    const dropActionIds = (existingActions || [])
      .map((row) => row.id as string)
      .filter((id) => !keepActionIds.has(id))
    if (dropActionIds.length > 0) {
      const { error } = await supabase
        .from('fears_to_action_actions')
        .delete()
        .eq('user_id', userId)
        .in('id', dropActionIds)
      if (error) throw new Error(error.message)
    }

    if (actions.length > 0) {
      const { error } = await supabase.from('fears_to_action_actions').upsert(
        actions.map((action) => ({
          id: action.id,
          fear_id: action.fear_id,
          session_id: sessionId,
          user_id: userId,
          title: action.title,
          notes: action.notes,
          kind: action.kind,
          negative_impact: action.negative_impact,
          positive_impact: action.positive_impact,
          priority_score: actionPriorityScore(action.negative_impact, action.positive_impact),
          sort_order: action.sort_order,
          aligned_goal_id: action.aligned_goal_id ?? null,
          aligned_goal_title: action.aligned_goal_title ?? null,
          alignment_type: action.alignment_type,
          alignment_note: action.alignment_note,
          existing_project_id: action.existing_project_id ?? null,
          existing_project_title: action.existing_project_title ?? null,
          suggested_project_title: action.suggested_project_title ?? null,
          accepted: action.accepted ?? false,
        })),
        { onConflict: 'id' }
      )
      if (error) throw new Error(error.message)
    }
  }

  const loaded = await loadExercise(supabase, userId, sessionId)
  if (!loaded) throw new Error('Exercise not found after save')
  return loaded
}

export async function loadLifeContext(supabase: SupabaseClient, userId: string) {
  const [{ data: goals }, { data: projects }, { data: vision }] = await Promise.all([
    supabase
      .from('goals')
      .select('id, title, goal_type, status')
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(40),
    supabase
      .from('projects')
      .select('id, title, category')
      .eq('user_id', userId)
      .eq('is_completed', false)
      .order('created_at', { ascending: false })
      .limit(60),
    supabase.from('user_vision').select('vision_statement').eq('user_id', userId).maybeSingle(),
  ])

  return {
    goals: (goals || []).map((goal) => ({
      id: goal.id as string,
      title: goal.title as string,
      goal_type: (goal.goal_type as string) || 'monthly',
      status: (goal.status as string) || 'active',
    })),
    projects: (projects || []).map((project) => ({
      id: project.id as string,
      title: project.title as string,
      category: (project.category as string) || null,
    })),
    vision: typeof vision?.vision_statement === 'string' ? vision.vision_statement : null,
  }
}

export async function loadExerciseBundle(supabase: SupabaseClient, userId: string) {
  const [context, sessions] = await Promise.all([
    loadLifeContext(supabase, userId),
    loadSessionList(supabase, userId),
  ])
  return { ...context, sessions }
}
