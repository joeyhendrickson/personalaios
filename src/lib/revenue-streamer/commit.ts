import type { SupabaseClient } from '@supabase/supabase-js'
import { getOrCreateCurrentWeek } from '@/lib/assistant/get-current-week'
import type { RsDetailedPlan, RsSession, RsStream } from './types'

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

export type CommitResult = {
  goalsCreated: number
  projectsCreated: number
  tasksCreated: number
  streams: RsStream[]
}

export async function commitRevenuePlanToDashboard(
  supabase: SupabaseClient,
  userId: string,
  session: RsSession,
  streams: RsStream[],
  plan: RsDetailedPlan,
  options: { createRevenueGoal?: boolean } = {}
): Promise<CommitResult> {
  const included = streams.filter((s) => s.included_in_plan)
  const projectByStream = new Map<string, string>()
  let goalsCreated = 0
  let projectsCreated = 0
  let tasksCreated = 0
  const updatedStreams: RsStream[] = []

  let revenueGoalId: string | null = null
  if (options.createRevenueGoal && session.goal_revenue_usd && session.goal_revenue_usd > 0) {
    const { data: goal, error } = await supabase
      .from('goals')
      .insert({
        user_id: userId,
        title: plan.title.slice(0, 255) || 'Revenue Streamer goal',
        description: plan.executive_summary.slice(0, 2000),
        goal_type: 'yearly',
        target_value: session.goal_revenue_usd,
        target_unit: 'USD',
        current_value: 0,
        status: 'active',
        priority_level: 4,
      })
      .select('id')
      .single()
    if (!error && goal) {
      revenueGoalId = goal.id as string
      goalsCreated += 1
    }
  }

  const week = await getOrCreateCurrentWeek(supabase)

  for (const stream of included) {
    let createdProjectId = stream.created_project_id
    let createdGoalId = stream.created_goal_id

    if (!createdProjectId) {
      const sort = await nextProjectSort(supabase, userId)
      const { data: project, error } = await supabase
        .from('projects')
        .insert({
          user_id: userId,
          week_id: week.id,
          project_sort_order: sort,
          title: stream.title.slice(0, 255),
          description: (stream.action_plan?.summary || stream.description).slice(0, 4000),
          category: 'business_growth',
          goal_id: revenueGoalId,
          target_points: 25,
          target_money: stream.estimated_monthly_revenue_usd ?? 0,
          current_points: 0,
          priority: stream.value_score >= 8 ? 'high' : stream.value_score >= 5 ? 'medium' : 'low',
        })
        .select('id')
        .single()
      if (!error && project) {
        createdProjectId = project.id as string
        projectsCreated += 1
        projectByStream.set(stream.id, createdProjectId)
      }
    } else {
      projectByStream.set(stream.id, createdProjectId)
    }

    if (revenueGoalId && !createdGoalId) {
      createdGoalId = revenueGoalId
    }

    await supabase
      .from('revenue_streamer_streams')
      .update({
        created_project_id: createdProjectId,
        created_goal_id: createdGoalId,
      })
      .eq('id', stream.id)
      .eq('user_id', userId)

    updatedStreams.push({
      ...stream,
      created_project_id: createdProjectId,
      created_goal_id: createdGoalId,
    })
  }

  const actionsForIncluded = plan.actions.filter((a) => included.some((s) => s.id === a.stream_id))

  let sortOrder = await nextTaskSort(supabase, userId)
  for (const action of actionsForIncluded) {
    const projectId = projectByStream.get(action.stream_id) ?? null
    const { error } = await supabase.from('tasks').insert({
      user_id: userId,
      ...(projectId ? { weekly_goal_id: projectId } : {}),
      title: action.title.slice(0, 255),
      description: `${action.description}\n\n(Week ${action.due_week} · Revenue Streamer)`,
      category: 'business_growth',
      points_value: 3,
      money_value: 0,
      sort_order: sortOrder++,
    })
    if (!error) tasksCreated += 1
  }

  return {
    goalsCreated,
    projectsCreated,
    tasksCreated,
    streams: updatedStreams.length ? updatedStreams : included,
  }
}
