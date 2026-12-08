import type { SupabaseClient } from '@supabase/supabase-js'
import type { RsLifeContext } from './types'

function linesFromProfile(raw: Record<string, unknown> | null | undefined): {
  snippet: string
  skills: string[]
  strengths: string[]
} {
  if (!raw) return { snippet: '', skills: [], strengths: [] }
  const skills = Array.isArray(raw.skills)
    ? raw.skills
        .map((s) => String(s).trim())
        .filter(Boolean)
        .slice(0, 30)
    : []
  const strengths = Array.isArray(raw.strengths)
    ? raw.strengths
        .map((s) => String(s).trim())
        .filter(Boolean)
        .slice(0, 20)
    : []
  const parts = [
    raw.professional_summary,
    raw.career_summary,
    raw.background_summary,
    raw.personality_summary,
  ]
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter(Boolean)
  return {
    snippet: parts.join('\n\n').slice(0, 4000),
    skills,
    strengths,
  }
}

export async function collectRevenueStreamerContext(
  supabase: SupabaseClient,
  userId: string
): Promise<RsLifeContext> {
  const [goalsRes, projectsRes, profileRes, tasksRes] = await Promise.all([
    supabase
      .from('goals')
      .select('id, title, goal_type, target_value, target_unit, status')
      .eq('user_id', userId)
      .in('status', ['active', 'in_progress'])
      .order('updated_at', { ascending: false })
      .limit(20),
    supabase
      .from('projects')
      .select('id, title, category')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(25),
    supabase.from('about_me_profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase
      .from('tasks')
      .select('title, category, status')
      .eq('user_id', userId)
      .eq('status', 'completed')
      .order('completed_at', { ascending: false })
      .limit(15),
  ])

  const profile = linesFromProfile(profileRes.data as Record<string, unknown> | null)
  const completedTitles = (tasksRes.data ?? [])
    .map((t) => String(t.title || '').trim())
    .filter(Boolean)

  if (completedTitles.length > 0 && profile.strengths.length === 0) {
    profile.strengths = completedTitles.slice(0, 8)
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

export function formatContextForPrompt(ctx: RsLifeContext): string {
  const goalLines =
    ctx.goals.length > 0
      ? ctx.goals.map((g) => `- ${g.title} (${g.goal_type})`).join('\n')
      : '- No active goals on file'
  const projectLines =
    ctx.projects.length > 0
      ? ctx.projects.map((p) => `- ${p.title}`).join('\n')
      : '- No recent projects'
  const skills =
    ctx.skills.length > 0 ? ctx.skills.join(', ') : 'Not listed — infer cautiously from writing'
  const strengths =
    ctx.strengths.length > 0 ? ctx.strengths.join(', ') : 'Infer from past work and projects'

  return `USER CONTEXT (LifeStacks)
Goals:
${goalLines}

Projects:
${projectLines}

Skills: ${skills}
Strengths / proven capabilities: ${strengths}

About (snippet):
${ctx.profile_snippet || '(No About Me profile yet)'}`
}
