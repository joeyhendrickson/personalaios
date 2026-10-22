import type { SupabaseClient } from '@supabase/supabase-js'
import { getOrCreateCurrentWeek } from '@/lib/assistant/get-current-week'
import { suggestedPointsForScore } from './prioritize'
import type { FtaAction, FtaActionKind } from './types'

function taskCategory(kind: FtaActionKind): string {
  return kind === 'fire' ? 'fires' : 'personal'
}

function projectCategory(kind: FtaActionKind): string {
  return kind === 'fire' ? 'fires' : 'personal'
}

async function nextTaskSort(supabase: SupabaseClient, userId: string): Promise<number> {
  const { data } = await supabase
    .from('tasks')
    .select('sort_order')
    .eq('user_id', userId)
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle()
  return (data?.sort_order || 0) + 1
}

async function nextProjectSort(supabase: SupabaseClient, userId: string): Promise<number> {
  const { data } = await supabase
    .from('projects')
    .select('project_sort_order')
    .eq('user_id', userId)
    .order('project_sort_order', { ascending: true })
    .limit(1)
    .maybeSingle()
  return data?.project_sort_order !== undefined && data?.project_sort_order !== null
    ? (data.project_sort_order as number) - 1
    : 0
}

async function createProject(
  supabase: SupabaseClient,
  userId: string,
  input: {
    title: string
    description: string
    category: string
    goalId: string | null
    points: number
    priority: 'low' | 'medium' | 'high'
  }
): Promise<string> {
  const week = await getOrCreateCurrentWeek(supabase)
  const sort = await nextProjectSort(supabase, userId)
  const { data, error } = await supabase
    .from('projects')
    .insert({
      user_id: userId,
      week_id: week.id,
      project_sort_order: sort,
      title: input.title.slice(0, 255),
      description: input.description,
      ...(input.goalId ? { goal_id: input.goalId } : {}),
      category: input.category,
      target_points: input.points,
      target_money: 0,
      current_points: 0,
      priority: input.priority,
    })
    .select('id')
    .single()
  if (error || !data) throw new Error(error?.message || 'Failed to create project')
  return data.id as string
}

async function createTask(
  supabase: SupabaseClient,
  userId: string,
  input: {
    title: string
    description: string
    category: string
    projectId: string | null
    points: number
  }
): Promise<string> {
  const sort = await nextTaskSort(supabase, userId)
  const { data, error } = await supabase
    .from('tasks')
    .insert({
      user_id: userId,
      ...(input.projectId ? { weekly_goal_id: input.projectId } : {}),
      title: input.title.slice(0, 255),
      description: input.description,
      category: input.category,
      points_value: input.points,
      money_value: 0,
      sort_order: sort,
    })
    .select('id')
    .single()
  if (error || !data) throw new Error(error?.message || 'Failed to create task')
  return data.id as string
}

export async function commitSelectedActions(
  supabase: SupabaseClient,
  userId: string,
  actions: FtaAction[]
): Promise<FtaAction[]> {
  const createdProjectByKey = new Map<string, string>()
  const updated: FtaAction[] = []

  for (const action of actions) {
    if (action.kind === 'skip' || action.created_task_id || action.created_project_id) {
      updated.push(action)
      continue
    }

    const points = suggestedPointsForScore(action.priority_score)
    const priority: 'low' | 'medium' | 'high' =
      action.priority_score >= 16 ? 'high' : action.priority_score >= 12 ? 'medium' : 'low'
    const description = [action.notes, action.alignment_note].filter(Boolean).join('\n\n')
    let projectId = action.existing_project_id
    let createdProjectId: string | null = action.created_project_id
    let createdTaskId: string | null = action.created_task_id

    if (action.kind === 'project') {
      const key = `new:${(action.suggested_project_title || action.title).toLowerCase()}`
      const existing = createdProjectByKey.get(key)
      if (existing) {
        createdProjectId = existing
        projectId = existing
      } else {
        createdProjectId = await createProject(supabase, userId, {
          title: action.suggested_project_title || action.title,
          description,
          category: projectCategory(action.kind),
          goalId: action.aligned_goal_id,
          points,
          priority,
        })
        createdProjectByKey.set(key, createdProjectId)
        projectId = createdProjectId
      }
    } else if (!projectId && action.suggested_project_title) {
      const key = `new:${action.suggested_project_title.toLowerCase()}`
      const existing = createdProjectByKey.get(key)
      if (existing) {
        projectId = existing
        createdProjectId = existing
      } else {
        createdProjectId = await createProject(supabase, userId, {
          title: action.suggested_project_title,
          description: `Opened from Fears to Action: ${action.title}`,
          category: projectCategory(action.kind),
          goalId: action.aligned_goal_id,
          points,
          priority,
        })
        createdProjectByKey.set(key, createdProjectId)
        projectId = createdProjectId
      }
    }

    if (action.kind === 'task' || action.kind === 'fire') {
      createdTaskId = await createTask(supabase, userId, {
        title: action.title,
        description,
        category: taskCategory(action.kind),
        projectId,
        points,
      })
    }

    const next: FtaAction = {
      ...action,
      accepted: true,
      created_task_id: createdTaskId,
      created_project_id: createdProjectId,
    }

    const { error } = await supabase
      .from('fears_to_action_actions')
      .update({
        accepted: true,
        created_task_id: createdTaskId,
        created_project_id: createdProjectId,
      })
      .eq('id', action.id)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)

    updated.push(next)
  }

  return updated
}
