import type { SupabaseClient } from '@supabase/supabase-js'
import { localDateString } from '@/lib/fitness/snapshot-daily-energy'
import { sumEarnedPoints } from '@/lib/points/sum-earned-points'
import {
  addLocalDays,
  sundayOfLocalWeek,
  weekdayIndexForTimezone,
  zonedLocalToUtc,
} from '@/lib/email-alerts/local-time'
import {
  DEMON_SLAYER_INACTIVITY_DAYS,
  type DsContextSnapshot,
  type DsHabitOption,
  type DsNamedItem,
} from './types'

function titleOf(row: { title?: string | null; name?: string | null } | null | undefined): string {
  return (row?.title || row?.name || '').trim()
}

function daysBetween(olderIso: string | null | undefined, now: Date): number | null {
  if (!olderIso) return null
  const t = new Date(olderIso).getTime()
  if (Number.isNaN(t)) return null
  return Math.floor((now.getTime() - t) / (1000 * 60 * 60 * 24))
}

export async function collectDemonSlayerContext(
  supabase: SupabaseClient,
  userId: string,
  timezone = 'America/New_York'
): Promise<{ context: DsContextSnapshot; habits: DsHabitOption[] }> {
  const now = new Date()
  const localDate = localDateString(timezone, now)
  const weekdayIndex = weekdayIndexForTimezone(timezone, now)
  const weekStart = sundayOfLocalWeek(localDate, weekdayIndex)
  const lastWeekStart = addLocalDays(weekStart, -7)
  const lookback = addLocalDays(localDate, -21)
  const lookbackIso = zonedLocalToUtc(lookback, 0, 0, timezone).toISOString()

  const [
    goalsRes,
    tasksRes,
    habitsRes,
    completionsRes,
    pointsRes,
    visionRes,
    installedRes,
    narrativeRes,
    soberRes,
    chatRes,
    profileRes,
  ] = await Promise.all([
    supabase
      .from('goals')
      .select('title, status, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(12),
    supabase
      .from('tasks')
      .select('title, status, completed_at, updated_at, points_value')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(60),
    supabase
      .from('daily_habits')
      .select('id, title, is_active, updated_at')
      .eq('user_id', userId)
      .eq('is_active', true)
      .limit(40),
    supabase
      .from('habit_completions')
      .select('habit_id, completed_at')
      .eq('user_id', userId)
      .gte('completed_at', lookbackIso)
      .limit(400),
    supabase
      .from('points_ledger')
      .select('points, created_at')
      .eq('user_id', userId)
      .gte('created_at', zonedLocalToUtc(lastWeekStart, 0, 0, timezone).toISOString())
      .limit(800),
    supabase
      .from('user_vision')
      .select('vision_statement, updated_at')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('installed_modules')
      .select('module_id')
      .eq('user_id', userId)
      .eq('is_active', true),
    supabase
      .from('narrative_integration_sessions')
      .select('rumination_level, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(5),
    supabase
      .from('sobriety_daily_logs')
      .select('log_date')
      .eq('user_id', userId)
      .order('log_date', { ascending: false })
      .limit(1),
    supabase
      .from('ai_usage_logs')
      .select('created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase.from('profiles').select('timezone').eq('id', userId).maybeSingle(),
  ])

  const tz = (profileRes.data?.timezone as string | undefined) || timezone

  const habits = habitsRes.data ?? []
  const habitTitle = new Map(habits.map((h) => [h.id as string, titleOf(h)]))
  const completions = completionsRes.data ?? []
  const tasks = tasksRes.data ?? []
  const points = pointsRes.data ?? []

  const activityTimes = [
    ...tasks.map((t) => (t.updated_at || t.completed_at) as string),
    ...completions.map((c) => c.completed_at as string),
    ...points.map((p) => p.created_at as string),
    ...(chatRes.data ?? []).map((u) => u.created_at as string),
    visionRes.data?.updated_at as string | undefined,
  ].filter(Boolean)

  const latest = activityTimes.sort().at(-1) ?? null
  const daysSince = daysBetween(latest, now) ?? DEMON_SLAYER_INACTIVITY_DAYS + 1

  const pointsThisWeek = sumEarnedPoints(
    points.filter((row) => localDateString(tz, new Date(row.created_at)) >= weekStart)
  )
  const pointsLastWeek = sumEarnedPoints(
    points.filter((row) => {
      const d = localDateString(tz, new Date(row.created_at))
      return d >= lastWeekStart && d < weekStart
    })
  )

  const byWeek = new Map<string, number>()
  for (const row of points) {
    const d = localDateString(tz, new Date(row.created_at))
    const wk = sundayOfLocalWeek(d, weekdayIndexForTimezone(tz, new Date(row.created_at)))
    const pts = Number(row.points) || 0
    if (pts > 0) byWeek.set(wk, (byWeek.get(wk) || 0) + pts)
  }
  const pointsPeakWeek = [...byWeek.values()].sort((a, b) => b - a)[0] ?? pointsThisWeek

  const byDay = new Map<string, number>()
  for (const row of points) {
    const d = localDateString(tz, new Date(row.created_at))
    const pts = Number(row.points) || 0
    if (pts > 0) byDay.set(d, (byDay.get(d) || 0) + pts)
  }
  const scored = [...byDay.entries()].sort((a, b) => b[1] - a[1])
  const greatDays = new Set(
    scored.slice(0, Math.max(2, Math.ceil(scored.length * 0.3))).map(([d]) => d)
  )
  const habitHits = new Map<string, number>()
  for (const row of completions) {
    const d = localDateString(tz, new Date(row.completed_at))
    if (!greatDays.has(d)) continue
    const title = habitTitle.get(row.habit_id as string)
    if (!title) continue
    habitHits.set(title, (habitHits.get(title) || 0) + 1)
  }
  const great_day_habits: DsNamedItem[] = [...habitHits.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([title]) => ({ title }))

  const recent_wins: DsNamedItem[] = tasks
    .filter((t) => t.status === 'completed')
    .slice(0, 6)
    .map((t) => ({
      title: titleOf(t),
      note: t.points_value ? `+${t.points_value} pts` : null,
    }))

  const active_goals: DsNamedItem[] = (goalsRes.data ?? [])
    .filter((g) => g.status !== 'completed' && g.status !== 'cancelled')
    .slice(0, 5)
    .map((g) => ({ title: titleOf(g) }))

  const threeDaysAgo = addLocalDays(localDate, -3)
  const neglected: DsNamedItem[] = []
  for (const habit of habits) {
    const last = completions
      .filter((c) => c.habit_id === habit.id)
      .map((c) => localDateString(tz, new Date(c.completed_at)))
      .sort()
      .at(-1)
    if (!last || last < threeDaysAgo) {
      neglected.push({
        title: titleOf(habit),
        note: last ? `Last done ${last}` : 'Not done recently',
      })
    }
  }

  const narrative = narrativeRes.data ?? []
  const rumVals = narrative
    .map((s) => s.rumination_level)
    .filter((n): n is number => typeof n === 'number')
  const avg_rumination =
    rumVals.length > 0 ? rumVals.reduce((a, b) => a + b, 0) / rumVals.length : null

  const lastSober = soberRes.data?.[0]?.log_date as string | undefined
  const last_sober_check_in_days = lastSober ? daysBetween(`${lastSober}T12:00:00Z`, now) : null

  const installed_modules = (installedRes.data ?? []).map((r) => r.module_id as string)

  const eligible = daysSince >= DEMON_SLAYER_INACTIVITY_DAYS
  const eligibility_reason = eligible
    ? `You have been quiet for ${daysSince} days — Demon Slayer helps you re-anchor without shame.`
    : `You were active ${daysSince} day${daysSince === 1 ? '' : 's'} ago. You can still run this anytime you feel off track.`

  const context: DsContextSnapshot = {
    days_since_last_activity: daysSince,
    eligible,
    eligibility_reason,
    vision: (visionRes.data?.vision_statement as string | null) || null,
    points_this_week: pointsThisWeek,
    points_last_week: pointsLastWeek,
    points_peak_week: pointsPeakWeek,
    week_delta: pointsThisWeek - pointsLastWeek,
    great_day_habits,
    recent_wins,
    active_goals,
    neglected: neglected.slice(0, 8),
    installed_modules,
    avg_rumination,
    last_sober_check_in_days,
  }

  const habitOptions: DsHabitOption[] = habits.map((h) => ({
    id: h.id as string,
    title: titleOf(h),
  }))

  return { context, habits: habitOptions }
}
