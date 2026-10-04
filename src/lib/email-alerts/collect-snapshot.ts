import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { firstNameFromDisplay } from '@/lib/dashboard/glance'
import { localDateString } from '@/lib/fitness/snapshot-daily-energy'
import { getValidCalendarAccessToken } from '@/lib/calendar/connection'
import { listCalendarEvents } from '@/lib/google-calendar'
import { sumEarnedPoints } from '@/lib/points/sum-earned-points'
import { getSiteUrl } from '@/lib/site-metadata'
import {
  addLocalDays,
  sundayOfLocalWeek,
  weekdayIndexForTimezone,
  weekdayNameForTimezone,
  zonedLocalToUtc,
} from './local-time'
import type { LifeNamedItem, LifeSnapshot } from './types'

function titleOf(row: { title?: string | null; name?: string | null } | null | undefined): string {
  return (row?.title || row?.name || '').trim()
}

function href(path: string): string {
  return `${getSiteUrl()}${path}`
}

function inLocalDate(iso: string | null | undefined, timezone: string, localDate: string): boolean {
  if (!iso) return false
  return localDateString(timezone, new Date(iso)) === localDate
}

export async function collectLifeSnapshot(
  admin: SupabaseClient,
  userId: string,
  timezone: string,
  accountEmail: string,
  displayName: string | null
): Promise<LifeSnapshot> {
  const now = new Date()
  const localDate = localDateString(timezone, now)
  const weekdayIndex = weekdayIndexForTimezone(timezone, now)
  const weekStart = sundayOfLocalWeek(localDate, weekdayIndex)
  const lastWeekStart = addLocalDays(weekStart, -7)
  const lookback = addLocalDays(localDate, -21)
  const lookbackIso = zonedLocalToUtc(lookback, 0, 0, timezone).toISOString()
  const dayStart = zonedLocalToUtc(localDate, 0, 0, timezone)
  const dayEnd = zonedLocalToUtc(localDate, 23, 59, timezone)

  const [
    goalsRes,
    projectsRes,
    tasksRes,
    habitsRes,
    completionsRes,
    prioritiesRes,
    pointsRes,
    energyRes,
    bioRes,
    visionRes,
    gratitudeRes,
    installedRes,
  ] = await Promise.all([
    admin
      .from('goals')
      .select('title, status, target_date, priority_level')
      .eq('user_id', userId)
      .order('priority_level', { ascending: true })
      .limit(12),
    admin
      .from('projects')
      .select('title, is_completed, deadline, target_date, priority')
      .eq('user_id', userId)
      .limit(20),
    admin
      .from('tasks')
      .select('title, status, priority, due_date, points_value, completed_at, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(80),
    admin
      .from('daily_habits')
      .select('id, title, is_active')
      .eq('user_id', userId)
      .eq('is_active', true)
      .limit(40),
    admin
      .from('habit_completions')
      .select('habit_id, completed_at, points_awarded')
      .eq('user_id', userId)
      .gte('completed_at', lookbackIso)
      .limit(400),
    admin
      .from('priorities')
      .select('title, is_completed, is_deleted, priority_score, created_at, updated_at')
      .eq('user_id', userId)
      .eq('is_completed', false)
      .eq('is_deleted', false)
      .order('priority_score', { ascending: false })
      .limit(12),
    admin
      .from('points_ledger')
      .select('points, description, created_at')
      .eq('user_id', userId)
      .gte('created_at', zonedLocalToUtc(lastWeekStart, 0, 0, timezone).toISOString())
      .limit(800),
    admin
      .from('fitness_energy_history')
      .select('self_energy_level, stress_level, sleep_hours, log_date')
      .eq('user_id', userId)
      .order('log_date', { ascending: false })
      .limit(3),
    admin
      .from('fitness_biometrics')
      .select('stress_level_1_10, energy_level_self_1_10, sleep_hours, recorded_at')
      .eq('user_id', userId)
      .order('recorded_at', { ascending: false })
      .limit(3),
    admin.from('user_vision').select('vision_statement').eq('user_id', userId).maybeSingle(),
    admin
      .from('gratitude_journal_entries')
      .select('entry_date, challenge_completed')
      .eq('user_id', userId)
      .eq('entry_date', localDate)
      .maybeSingle(),
    admin.from('installed_modules').select('module_id').eq('user_id', userId).eq('is_active', true),
  ])

  const habits = habitsRes.data ?? []
  const habitTitle = new Map(habits.map((h) => [h.id as string, titleOf(h)]))
  const completions = completionsRes.data ?? []
  const habitsDoneToday = [
    ...new Set(
      completions
        .filter((row) => inLocalDate(row.completed_at, timezone, localDate))
        .map((row) => habitTitle.get(row.habit_id as string) || '')
        .filter(Boolean)
    ),
  ].map((title) => ({ title, href: href('/dashboard') }))

  const doneIds = new Set(
    completions
      .filter((row) => inLocalDate(row.completed_at, timezone, localDate))
      .map((row) => row.habit_id)
  )
  const habitsOpen = habits
    .filter((h) => !doneIds.has(h.id))
    .slice(0, 8)
    .map((h) => ({ title: titleOf(h), href: href('/dashboard') }))

  const tasks = tasksRes.data ?? []
  const completedToday = tasks
    .filter(
      (t) =>
        t.status === 'completed' && inLocalDate(t.completed_at || t.updated_at, timezone, localDate)
    )
    .slice(0, 10)
    .map((t) => ({
      title: titleOf(t),
      note: t.points_value ? `+${t.points_value} pts` : null,
      href: href('/dashboard'),
    }))

  const openTasks = tasks
    .filter((t) => t.status !== 'completed')
    .slice(0, 8)
    .map((t) => ({
      title: titleOf(t),
      note: t.due_date ? `Due ${t.due_date}` : t.priority ? String(t.priority) : null,
      href: href('/dashboard'),
    }))

  const goals = (goalsRes.data ?? [])
    .filter((g) => g.status !== 'completed' && g.status !== 'cancelled')
    .slice(0, 5)
    .map((g) => ({
      title: titleOf(g),
      note: g.target_date ? `Target ${g.target_date}` : null,
      href: href('/dashboard'),
    }))

  const projects = (projectsRes.data ?? [])
    .filter((p) => !p.is_completed)
    .slice(0, 6)
    .map((p) => ({
      title: titleOf(p),
      note: p.deadline || p.target_date || p.priority || null,
      href: href('/dashboard'),
    }))

  const points = pointsRes.data ?? []
  const pointsToday = sumEarnedPoints(
    points.filter((row) => inLocalDate(row.created_at, timezone, localDate))
  )
  const pointsThisWeek = sumEarnedPoints(
    points.filter((row) => localDateString(timezone, new Date(row.created_at)) >= weekStart)
  )
  const pointsLastWeek = sumEarnedPoints(
    points.filter((row) => {
      const d = localDateString(timezone, new Date(row.created_at))
      return d >= lastWeekStart && d < weekStart
    })
  )

  const byDay = new Map<string, number>()
  for (const row of points) {
    const d = localDateString(timezone, new Date(row.created_at))
    const pts = Number(row.points) || 0
    if (pts > 0) byDay.set(d, (byDay.get(d) || 0) + pts)
  }
  const scored = [...byDay.entries()].sort((a, b) => b[1] - a[1])
  const greatDays = new Set(
    scored.slice(0, Math.max(2, Math.ceil(scored.length * 0.3))).map(([d]) => d)
  )
  const habitHits = new Map<string, number>()
  for (const row of completions) {
    const d = localDateString(timezone, new Date(row.completed_at))
    if (!greatDays.has(d)) continue
    const title = habitTitle.get(row.habit_id as string)
    if (!title) continue
    habitHits.set(title, (habitHits.get(title) || 0) + 1)
  }
  const greatDayPatterns = [...habitHits.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([title]) => title)

  const neglected: LifeNamedItem[] = []
  const threeDaysAgo = addLocalDays(localDate, -3)
  for (const habit of habits) {
    const last = completions
      .filter((c) => c.habit_id === habit.id)
      .map((c) => localDateString(timezone, new Date(c.completed_at)))
      .sort()
      .at(-1)
    if (!last || last < threeDaysAgo) {
      neglected.push({
        title: titleOf(habit),
        note: last ? `Last done ${last}` : 'Not done recently',
        href: href('/dashboard'),
      })
    }
  }
  for (const p of prioritiesRes.data ?? []) {
    neglected.push({
      title: titleOf(p),
      note: 'Prioritized, still open',
      href: href('/dashboard'),
    })
  }
  for (const t of openTasks.slice(0, 3)) {
    if (!neglected.some((n) => n.title === t.title)) neglected.push(t)
  }

  const energyRow = energyRes.data?.[0]
  const bioRow = bioRes.data?.[0]
  const energy = energyRow?.self_energy_level ?? bioRow?.energy_level_self_1_10 ?? null
  const stress = energyRow?.stress_level ?? bioRow?.stress_level_1_10 ?? null
  const sleepHours = energyRow?.sleep_hours ?? bioRow?.sleep_hours ?? null

  let calendarToday: LifeNamedItem[] = []
  try {
    const { accessToken } = await getValidCalendarAccessToken(admin, userId)
    const events = await listCalendarEvents(accessToken, {
      timeMin: dayStart.toISOString(),
      timeMax: dayEnd.toISOString(),
    })
    calendarToday = (events || []).slice(0, 8).map((event) => ({
      title: event.title || 'Busy',
      note: event.start || null,
      href: href('/modules/calendar-ai'),
    }))
  } catch {
    calendarToday = []
  }

  return {
    userId,
    firstName: firstNameFromDisplay(displayName, accountEmail),
    displayName: displayName || firstNameFromDisplay(null, accountEmail),
    accountEmail,
    timezone,
    localDate,
    weekday: weekdayNameForTimezone(timezone, now),
    weekdayIndex,
    vision: (visionRes.data?.vision_statement as string | null) || null,
    goals,
    projects,
    openTasks,
    completedToday,
    habitsOpen,
    habitsDoneToday,
    greatDayPatterns,
    neglected: neglected.slice(0, 8),
    pointsToday,
    pointsThisWeek,
    pointsLastWeek,
    weekDelta: pointsThisWeek - pointsLastWeek,
    calendarToday,
    energy: energy == null ? null : Number(energy),
    stress: stress == null ? null : Number(stress),
    sleepHours: sleepHours == null ? null : Number(sleepHours),
    gratitudeDoneToday: Boolean(gratitudeRes.data?.challenge_completed),
    installedModules: (installedRes.data ?? []).map((row) => row.module_id as string),
  }
}
