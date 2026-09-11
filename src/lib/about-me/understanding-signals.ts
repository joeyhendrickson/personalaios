import 'server-only'

import { createAdminClient } from '@/lib/supabaseAdmin'
import { estimatePersonalityConfidence, sanitizeAttributes } from './attributes'
import { computeUnderstanding, type UnderstandingSnapshot } from './understanding'

function daysBetween(iso: string | null | undefined, now = Date.now()): number | null {
  if (!iso) return null
  const t = new Date(iso).getTime()
  if (!Number.isFinite(t)) return null
  return Math.max(0, (now - t) / (1000 * 60 * 60 * 24))
}

function uniqueDayCount(timestamps: string[]): number {
  return new Set(timestamps.map((iso) => iso.slice(0, 10))).size
}

function weeklyStreak(timestamps: string[], now = new Date()): number {
  const weeks = new Set(
    timestamps.map((iso) => {
      const d = new Date(iso)
      const utc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
      const week = Math.floor(utc / (7 * 24 * 60 * 60 * 1000))
      return week
    })
  )
  if (!weeks.size) return 0
  const current = Math.floor(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / (7 * 24 * 60 * 60 * 1000)
  )
  let streak = 0
  for (let w = current; weeks.has(w); w -= 1) streak += 1
  if (streak === 0 && weeks.has(current - 1)) {
    for (let w = current - 1; weeks.has(w); w -= 1) streak += 1
  }
  return streak
}

export async function collectAndScoreUnderstanding(userId: string): Promise<UnderstandingSnapshot> {
  const supabase = createAdminClient()
  const now = Date.now()
  const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString()

  const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString()
  const [documentsRes, profileRes, confirmRes, modulesRes, usageRes, cacheRes, dashboardRes] =
    await Promise.all([
      supabase
        .from('about_me_documents')
        .select('source_type, word_count, created_at')
        .eq('user_id', userId),
      supabase.from('about_me_profiles').select('*').eq('user_id', userId).maybeSingle(),
      supabase
        .from('about_me_confirmations')
        .select('id, aligned, created_at')
        .eq('user_id', userId)
        .eq('aligned', true),
      supabase
        .from('installed_modules')
        .select('module_id')
        .eq('user_id', userId)
        .eq('is_active', true),
      supabase
        .from('ai_usage_logs')
        .select('created_at')
        .eq('user_id', userId)
        .eq('module', 'chat')
        .gte('created_at', thirtyDaysAgo)
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('user_context_cache')
        .select('module_context_json, last_full_refresh_at, updated_at')
        .eq('user_id', userId)
        .maybeSingle(),
      Promise.all([
        supabase.from('goals').select('id, status').eq('user_id', userId),
        supabase.from('projects').select('id, is_completed').eq('user_id', userId),
        supabase
          .from('tasks')
          .select('id, status, updated_at')
          .eq('user_id', userId)
          .eq('status', 'completed')
          .gte('updated_at', sevenDaysAgo),
        supabase
          .from('daily_habit_completions')
          .select('id, completed_at')
          .eq('user_id', userId)
          .gte('completed_at', sevenDaysAgo),
      ]),
    ])

  const documents = documentsRes.error ? [] : (documentsRes.data ?? [])
  const profile = (profileRes.error ? null : profileRes.data) as Record<string, unknown> | null
  const confirmations = confirmRes.error ? [] : (confirmRes.data ?? [])
  const modules = modulesRes.error ? [] : (modulesRes.data ?? [])
  const usage = usageRes.error ? [] : (usageRes.data ?? [])
  const cache = (cacheRes.error ? null : cacheRes.data) as Record<string, unknown> | null
  const [goalsRes, projectsRes, tasksRes, habitsRes] = dashboardRes
  const activeGoals = (goalsRes.error ? [] : (goalsRes.data ?? [])).filter(
    (g) => (g as { status?: string }).status !== 'completed'
  ).length
  const activeProjects = (projectsRes.error ? [] : (projectsRes.data ?? [])).filter(
    (p) => !(p as { is_completed?: boolean }).is_completed
  ).length
  const completedTasks = tasksRes.error ? 0 : (tasksRes.data ?? []).length
  const habitDays = new Set(
    (habitsRes.error ? [] : (habitsRes.data ?? [])).map((row) => {
      const stamp =
        (row as { completed_at?: string; created_at?: string }).completed_at ||
        (row as { created_at?: string }).created_at ||
        ''
      return stamp.slice(0, 10)
    })
  ).size
  const dashboardActivity = activeGoals + activeProjects + completedTasks + habitDays

  const moduleContext = Array.isArray(cache?.module_context_json)
    ? (cache?.module_context_json as Array<{ hasData?: boolean }>)
    : []
  const modulesWithData =
    moduleContext.filter((m) => m.hasData).length || Math.min(modules.length, 1)

  const totalWords = documents.reduce((sum, d) => sum + (Number(d.word_count) || 0), 0)
  const sourceTypes = new Set(documents.map((d) => d.source_type).filter(Boolean)).size
  const attributes = sanitizeAttributes(profile?.attributes)
  const storedConfidence =
    typeof profile?.personality_confidence === 'number'
      ? Number(profile.personality_confidence)
      : estimatePersonalityConfidence({
          totalWords,
          documentCount: documents.length,
          sourceTypes,
          attributeCount: attributes.length,
          zodiacResolved: Boolean(profile?.zodiac_sign),
        })

  const activityTimes = [
    ...usage.map((u) => u.created_at as string),
    ...documents.map((d) => d.created_at as string),
    typeof profile?.last_generated_at === 'string' ? profile.last_generated_at : '',
    typeof profile?.last_advisor_confirmed_at === 'string' ? profile.last_advisor_confirmed_at : '',
    typeof cache?.updated_at === 'string' ? cache.updated_at : '',
  ].filter(Boolean)

  const latest = activityTimes.sort().at(-1)
  const daysSince = daysBetween(latest, now) ?? 40

  return computeUnderstanding({
    documentCount: documents.length,
    totalWords,
    sourceTypes,
    hasPersonalitySummary: Boolean(profile?.personality_summary),
    attributeCount: attributes.length,
    personalityConfidence: storedConfidence,
    modulesWithData,
    dashboardActivity,
    advisorTurns: usage.length,
    recentAdvisorDays: uniqueDayCount(usage.map((u) => u.created_at as string)),
    daysSinceLastActivity: daysSince,
    confirmationCount:
      typeof profile?.confirmed_interaction_count === 'number'
        ? Number(profile.confirmed_interaction_count)
        : confirmations.length,
    weeklyStreak: weeklyStreak(activityTimes),
  })
}

export async function persistUnderstandingScore(
  userId: string,
  snapshot: UnderstandingSnapshot
): Promise<void> {
  const supabase = createAdminClient()
  try {
    await supabase
      .from('about_me_profiles')
      .update({
        understanding_score: snapshot.score,
        understanding_level: snapshot.level,
        understanding_breakdown: snapshot.breakdown,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
  } catch (err) {
    console.error('[about-me] persist understanding failed', err)
  }
}
