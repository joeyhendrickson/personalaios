import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { commitRevenuePlanToDashboard } from '@/lib/revenue-streamer/commit'
import { checkRevision, loadExercise, rsErrorResponse } from '@/lib/revenue-streamer/persist'
import { commitSchema } from '@/lib/revenue-streamer/validate'
import { currentDetailedPlan } from '@/lib/revenue-streamer/planning-state'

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
    if (!exercise) return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    if (exercise.session.plan_committed_at) {
      return NextResponse.json({
        ...exercise,
        valueSummary: exercise.session.value_summary,
        goalsCreated: 0,
        projectsCreated: 0,
        tasksCreated: 0,
        alreadyCommitted: true,
      })
    }
    checkRevision(exercise.session, body.expectedRevision)
    if (!currentDetailedPlan(exercise)) {
      return NextResponse.json(
        { error: 'Generate a current detailed plan first.' },
        { status: 409 }
      )
    }

    const result = await commitRevenuePlanToDashboard(
      supabase,
      exercise.session,
      body.createRevenueGoal ?? true
    )
    return NextResponse.json(result)
  } catch (error) {
    return rsErrorResponse(error, 'Failed to commit plan')
  }
}
