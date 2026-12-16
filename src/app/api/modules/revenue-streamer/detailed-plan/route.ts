import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { collectRevenueStreamerContext } from '@/lib/revenue-streamer/context'
import { generateDetailedPlan } from '@/lib/revenue-streamer/detailed-plan'
import {
  checkRevision,
  loadExercise,
  rsErrorResponse,
  saveExercise,
} from '@/lib/revenue-streamer/persist'
import { detailedPlanSchema } from '@/lib/revenue-streamer/validate'
import {
  readCachedDetailedPlan,
  writeCachedDetailedPlan,
} from '@/lib/revenue-streamer/rs-session-cache'
import { detailedPlanInput, matchesStreamIds } from '@/lib/revenue-streamer/planning-state'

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
    const body = detailedPlanSchema.parse(await request.json())
    const exercise = await loadExercise(supabase, user.id, body.sessionId)
    if (!exercise) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    checkRevision(exercise.session, body.expectedRevision)
    const streams = exercise.streams.filter((s) => s.included_in_plan)
    if (!streams.length || !matchesStreamIds(body.streamIds, streams)) {
      return NextResponse.json(
        { error: 'Include at least one current stream in the plan.' },
        { status: 400 }
      )
    }

    const inputHash = detailedPlanInput(exercise.session, exercise.streams)
    const snapshot = exercise.session.context_snapshot ?? null

    let fromCache = false
    let plan = body.forceRefresh === true ? null : readCachedDetailedPlan(snapshot, inputHash)

    if (plan) {
      fromCache = true
    } else {
      const ctx = await collectRevenueStreamerContext(supabase, user.id)
      const roadmap = exercise.session.roadmap?.scenario ? exercise.session.roadmap : null
      plan = await generateDetailedPlan(exercise.session, streams, ctx, roadmap, {
        userId: user.id,
        route: '/api/modules/revenue-streamer/detailed-plan',
      })
    }

    plan = { ...plan, input_hash: inputHash }
    const nextSnapshot = writeCachedDetailedPlan(snapshot, inputHash, plan)

    const updated = await saveExercise(supabase, exercise.session, {
      detailed_plan: plan,
      status: 'plan',
      context_snapshot: nextSnapshot,
    })

    return NextResponse.json({ ...updated, plan, sessionId: body.sessionId, fromCache })
  } catch (error) {
    return rsErrorResponse(error, 'Failed to generate detailed plan')
  }
}
