import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  DsContextSnapshot,
  DsPhaseData,
  DsRecommendation,
  DsSession,
  DsSessionListItem,
  DsStep,
  DsValueSummary,
} from './types'
import { buildDemonSlayerRecommendations } from './recommend'

export const DS_MIGRATION_HINT =
  'Demon Slayer tables are not in the database yet. Run supabase/migrations/106_demon_slayer.sql.'

export function isMissingDsTable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /demon_slayer|does not exist|schema cache/i.test(message)
}

const emptyPhaseData = (): DsPhaseData => ({
  gap_behaviors: [],
  gap_notes: '',
  trigger_event: '',
  trigger_emotion: '',
  replacement_behavior: '',
  short_term_relief: '',
  long_term_cost: '',
  protected_fear: '',
  sabotage_insight: '',
  vision_refreshed: '',
  recommit_habit_id: null,
  recommit_habit_title: '',
  recommit_action_title: '',
  created_task_id: null,
  seed_fear_for_fta: '',
})

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

export function mapSession(row: Record<string, unknown>): DsSession {
  const phase = (row.phase_data as Partial<DsPhaseData> | null) ?? {}
  const merged: DsPhaseData = { ...emptyPhaseData(), ...phase }
  return {
    id: asString(row.id),
    user_id: asString(row.user_id),
    status: (asString(row.status) || 'welcome') as DsStep,
    days_inactive_at_start:
      row.days_inactive_at_start == null ? null : asNumber(row.days_inactive_at_start),
    context_snapshot: (row.context_snapshot as DsContextSnapshot) ?? {
      days_since_last_activity: 0,
      eligible: false,
      eligibility_reason: '',
      vision: null,
      points_this_week: 0,
      points_last_week: 0,
      points_peak_week: 0,
      week_delta: 0,
      great_day_habits: [],
      recent_wins: [],
      active_goals: [],
      neglected: [],
      installed_modules: [],
      avg_rumination: null,
      last_sober_check_in_days: null,
    },
    phase_data: merged,
    recommendations: (row.recommendations as DsRecommendation[]) ?? [],
    conclusion: asNullableString(row.conclusion),
    value_summary: (row.value_summary as DsValueSummary | null) ?? null,
    started_at: asString(row.started_at),
    completed_at: asNullableString(row.completed_at),
    minutes_spent: row.minutes_spent == null ? null : asNumber(row.minutes_spent),
    created_at: asString(row.created_at),
    updated_at: asString(row.updated_at),
  }
}

export async function loadSession(
  supabase: SupabaseClient,
  userId: string,
  sessionId: string
): Promise<DsSession | null> {
  const { data, error } = await supabase
    .from('demon_slayer_sessions')
    .select('*')
    .eq('user_id', userId)
    .eq('id', sessionId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return mapSession(data as Record<string, unknown>)
}

export async function loadLatestSession(
  supabase: SupabaseClient,
  userId: string
): Promise<DsSession | null> {
  const { data, error } = await supabase
    .from('demon_slayer_sessions')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return mapSession(data as Record<string, unknown>)
}

export async function listSessions(
  supabase: SupabaseClient,
  userId: string
): Promise<DsSessionListItem[]> {
  const { data, error } = await supabase
    .from('demon_slayer_sessions')
    .select(
      'id, status, started_at, completed_at, updated_at, days_inactive_at_start, phase_data, conclusion'
    )
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(12)
  if (error) throw error
  return (data ?? []).map((row) => {
    const phase = (row.phase_data as Partial<DsPhaseData> | null) ?? {}
    const preview =
      asNullableString(row.conclusion) ||
      phase.protected_fear?.slice(0, 80) ||
      phase.sabotage_insight?.slice(0, 80) ||
      ''
    return {
      id: row.id as string,
      status: row.status as DsStep,
      started_at: row.started_at as string,
      completed_at: (row.completed_at as string | null) ?? null,
      updated_at: row.updated_at as string,
      days_inactive_at_start: row.days_inactive_at_start as number | null,
      preview,
    }
  })
}

export async function createSession(
  supabase: SupabaseClient,
  userId: string,
  context: DsContextSnapshot
): Promise<DsSession> {
  const { data, error } = await supabase
    .from('demon_slayer_sessions')
    .insert({
      user_id: userId,
      status: 'welcome',
      days_inactive_at_start: context.days_since_last_activity,
      context_snapshot: context,
      phase_data: emptyPhaseData(),
      recommendations: [],
    })
    .select('*')
    .single()
  if (error) throw error
  return mapSession(data as Record<string, unknown>)
}

export async function upsertSessionProgress(
  supabase: SupabaseClient,
  userId: string,
  sessionId: string,
  status: DsStep,
  phaseDataPatch: Partial<DsPhaseData>,
  existing: DsSession
): Promise<DsSession> {
  const phase_data: DsPhaseData = { ...existing.phase_data, ...phaseDataPatch }
  let recommendations = existing.recommendations
  if (status === 'loop_router' || status === 'recommit' || status === 'complete') {
    recommendations = buildDemonSlayerRecommendations(existing.context_snapshot, phase_data)
    if (!phase_data.seed_fear_for_fta && phase_data.protected_fear) {
      phase_data.seed_fear_for_fta = phase_data.protected_fear
    }
  }

  const { data, error } = await supabase
    .from('demon_slayer_sessions')
    .update({
      status,
      phase_data,
      recommendations,
    })
    .eq('user_id', userId)
    .eq('id', sessionId)
    .select('*')
    .single()
  if (error) throw error
  return mapSession(data as Record<string, unknown>)
}

export async function concludeSession(
  supabase: SupabaseClient,
  userId: string,
  session: DsSession,
  conclusion: string,
  minutesSpent: number,
  createdTaskId: string | null
): Promise<DsSession> {
  const value_summary: DsValueSummary = {
    minutes_spent: minutesSpent,
    days_inactive:
      session.days_inactive_at_start ?? session.context_snapshot.days_since_last_activity,
    recommendations_count: session.recommendations.length,
    task_created: Boolean(createdTaskId),
    gap_behaviors_count: session.phase_data.gap_behaviors.length,
  }

  const phase_data = {
    ...session.phase_data,
    created_task_id: createdTaskId,
  }

  const { data, error } = await supabase
    .from('demon_slayer_sessions')
    .update({
      status: 'complete',
      conclusion,
      completed_at: new Date().toISOString(),
      minutes_spent: minutesSpent,
      value_summary,
      phase_data,
    })
    .eq('user_id', userId)
    .eq('id', session.id)
    .select('*')
    .single()
  if (error) throw error
  return mapSession(data as Record<string, unknown>)
}
