import type { SupabaseClient } from '@supabase/supabase-js'
import type { RsLifeContext } from './types'

const PROFILE_SNIPPET_MAX = 600
const GOAL_LIMIT = 8
const PROJECT_LIMIT = 8

function traitsToSkills(traits: unknown): string[] {
  if (!Array.isArray(traits)) return []
  return traits
    .map((t) => {
      if (typeof t === 'string') return t.trim()
      if (t && typeof t === 'object' && typeof (t as { name?: string }).name === 'string') {
        return String((t as { name: string }).name).trim()
      }
      return ''
    })
    .filter(Boolean)
    .slice(0, 12)
}

function attributeNames(attributes: unknown): string[] {
  if (!Array.isArray(attributes)) return []
  return attributes
    .map((item) => {
      if (!item || typeof item !== 'object') return ''
      const name = (item as { name?: unknown }).name
      return typeof name === 'string' ? name.trim() : ''
    })
    .filter(Boolean)
    .slice(0, 8)
}

/** Map real `about_me_profiles` columns — not resume fields (those do not exist on this table). */
function linesFromAboutMeProfile(raw: Record<string, unknown> | null | undefined): {
  snippet: string
  skills: string[]
  strengths: string[]
} {
  if (!raw) return { snippet: '', skills: [], strengths: [] }

  const parts: string[] = []
  if (typeof raw.personality_summary === 'string' && raw.personality_summary.trim()) {
    parts.push(raw.personality_summary.trim())
  }
  if (typeof raw.myers_briggs === 'string' && raw.myers_briggs.trim()) {
    parts.push(`MBTI: ${raw.myers_briggs.trim()}`)
  }
  if (typeof raw.myers_briggs_rationale === 'string' && raw.myers_briggs_rationale.trim()) {
    parts.push(raw.myers_briggs_rationale.trim().slice(0, 200))
  }

  const skills = traitsToSkills(raw.traits)
  const strengths = attributeNames(raw.attributes)

  return {
    snippet: parts.join('\n\n').slice(0, PROFILE_SNIPPET_MAX),
    skills,
    strengths,
  }
}

async function fetchLifeContextRows(supabase: SupabaseClient, userId: string) {
  return Promise.all([
    supabase
      .from('goals')
      .select('id, title, goal_type, target_value, target_unit, status')
      .eq('user_id', userId)
      .in('status', ['active', 'in_progress'])
      .order('updated_at', { ascending: false })
      .limit(GOAL_LIMIT),
    supabase
      .from('projects')
      .select('id, title, category')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(PROJECT_LIMIT),
    supabase
      .from('about_me_profiles')
      .select('personality_summary, traits, attributes, myers_briggs, myers_briggs_rationale')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('tasks')
      .select('title')
      .eq('user_id', userId)
      .eq('status', 'completed')
      .order('completed_at', { ascending: false })
      .limit(6),
  ])
}

function mapLifeContext(
  goalsRes: Awaited<ReturnType<typeof fetchLifeContextRows>>[0],
  projectsRes: Awaited<ReturnType<typeof fetchLifeContextRows>>[1],
  profileRes: Awaited<ReturnType<typeof fetchLifeContextRows>>[2],
  tasksRes: Awaited<ReturnType<typeof fetchLifeContextRows>>[3]
): RsLifeContext {
  const profile = linesFromAboutMeProfile(profileRes.data as Record<string, unknown> | null)
  const completedTitles = (tasksRes.data ?? [])
    .map((t) => String(t.title || '').trim())
    .filter(Boolean)

  if (completedTitles.length > 0 && profile.strengths.length === 0) {
    profile.strengths = completedTitles.slice(0, 6)
  }

  return {
    goals: (goalsRes.data ?? []).map((g) => ({
      id: g.id as string,
      title: String(g.title || ''),
      goal_type: String(g.goal_type || ''),
      target_value: g.target_value as number | null | undefined,
      target_unit: (g.target_unit as string | null) ?? null,
    })),
    projects: (projectsRes.data ?? []).map((p) => ({
      id: p.id as string,
      title: String(p.title || ''),
      category: (p.category as string | null) ?? null,
    })),
    skills: profile.skills,
    strengths: profile.strengths,
    profile_snippet: profile.snippet,
  }
}

export async function collectRevenueStreamerContext(
  supabase: SupabaseClient,
  userId: string
): Promise<RsLifeContext> {
  const rows = await fetchLifeContextRows(supabase, userId)
  return mapLifeContext(rows[0], rows[1], rows[2], rows[3])
}

/**
 * Analyze uses a short write-up-first prompt — not Advisor `user_context_cache` / full profile.
 */
export function formatContextForPrompt(ctx: RsLifeContext): string {
  const goalLines =
    ctx.goals.length > 0 ? ctx.goals.map((g) => `- ${g.title.slice(0, 80)}`).join('\n') : ''
  const projectLines =
    ctx.projects.length > 0 ? ctx.projects.map((p) => `- ${p.title.slice(0, 80)}`).join('\n') : ''
  const skills = ctx.skills.length > 0 ? ctx.skills.join(', ').slice(0, 200) : ''
  const strengths = ctx.strengths.length > 0 ? ctx.strengths.join(', ').slice(0, 200) : ''
  const about = ctx.profile_snippet.trim()

  const blocks: string[] = [
    'OPTIONAL BACKGROUND (short; the USER WRITE-UP below is the source of truth for revenue ideas):',
  ]
  if (goalLines) blocks.push(`Active goals:\n${goalLines}`)
  if (projectLines) blocks.push(`Recent projects:\n${projectLines}`)
  if (skills) blocks.push(`Traits/skills: ${skills}`)
  if (strengths) blocks.push(`Strengths: ${strengths}`)
  if (about) blocks.push(`About (brief):\n${about}`)
  if (blocks.length === 1) {
    blocks.push('(No LifeStacks profile on file — use only the write-up.)')
  }

  return blocks.join('\n\n')
}
