import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildRevenueRoadmap } from '@/lib/revenue-streamer/roadmap'
import {
  checkRevision,
  loadExercise,
  rsErrorResponse,
  saveExercise,
} from '@/lib/revenue-streamer/persist'
import { roadmapSchema } from '@/lib/revenue-streamer/validate'
import { matchesStreamIds, reconcilePlanningState } from '@/lib/revenue-streamer/planning-state'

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
    const body = roadmapSchema.parse(await request.json())
    const exercise = await loadExercise(supabase, user.id, body.sessionId)
    if (!exercise) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    checkRevision(exercise.session, body.expectedRevision)
    const selected = exercise.streams.filter((s) => s.selected)
    if (!selected.length || !matchesStreamIds(body.streamIds, selected)) {
      return NextResponse.json({ error: 'Use the current roadmap selections.' }, { status: 400 })
    }

    const goalRevenue =
      body.goalRevenueUsd !== undefined ? body.goalRevenueUsd : exercise.session.goal_revenue_usd
    const goalMonths =
      body.goalMonths !== undefined ? body.goalMonths : exercise.session.goal_months

    const roadmap = buildRevenueRoadmap(
      selected,
      goalRevenue,
      goalMonths,
      body.scenario,
      body.parallelSetups
    )
    const mutation = reconcilePlanningState(exercise, {
      roadmap,
      goal_revenue_usd: goalRevenue,
      goal_months: goalMonths,
      status: 'goals',
    })
    return NextResponse.json(await saveExercise(supabase, exercise.session, mutation.fields))
  } catch (error) {
    return rsErrorResponse(error, 'Failed to build roadmap')
  }
}
