import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { commitRevenuePlanToDashboard } from '@/lib/revenue-streamer/commit'
import {
  isMissingRsTable,
  loadExercise,
  RS_MIGRATION_HINT,
  updateSessionFields,
} from '@/lib/revenue-streamer/persist'
import { commitSchema } from '@/lib/revenue-streamer/validate'

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = commitSchema.parse(await request.json())
    const exercise = await loadExercise(supabase, user.id, body.sessionId)
    if (!exercise?.session.detailed_plan) {
      return NextResponse.json({ error: 'Generate a detailed plan first' }, { status: 400 })
    }

    const result = await commitRevenuePlanToDashboard(
      supabase,
      user.id,
      exercise.session,
      exercise.streams,
      exercise.session.detailed_plan,
      { createRevenueGoal: body.createRevenueGoal ?? true }
    )

    const valueSummary = {
      streams_count: exercise.streams.length,
      selected_count: exercise.streams.filter((s) => s.included_in_plan).length,
      goals_created: result.goalsCreated,
      projects_created: result.projectsCreated,
      tasks_created: result.tasksCreated,
      minutes_spent: exercise.session.minutes_spent ?? 0,
    }

    const session = await updateSessionFields(supabase, user.id, body.sessionId, {
      plan_committed_at: new Date().toISOString(),
      status: 'complete',
      completed_at: new Date().toISOString(),
      value_summary: valueSummary,
      conclusion: `Added ${result.projectsCreated} project(s), ${result.tasksCreated} task(s), and ${result.goalsCreated} goal(s) to your dashboard.`,
    })

    return NextResponse.json({ session, ...result, valueSummary })
  } catch (error) {
    console.error('Revenue Streamer commit:', error)
    const missing = isMissingRsTable(error)
    return NextResponse.json(
      { error: missing ? RS_MIGRATION_HINT : 'Failed to commit plan' },
      { status: missing ? 409 : 500 }
    )
  }
}
