import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { collectRevenueStreamerContext } from '@/lib/revenue-streamer/context'
import { generateDetailedPlan } from '@/lib/revenue-streamer/detailed-plan'
import {
  isMissingRsTable,
  loadExercise,
  RS_MIGRATION_HINT,
  updateSessionFields,
} from '@/lib/revenue-streamer/persist'
import { detailedPlanSchema } from '@/lib/revenue-streamer/validate'
import {
  hashDetailedPlanInput,
  readCachedDetailedPlan,
  writeCachedDetailedPlan,
} from '@/lib/revenue-streamer/rs-session-cache'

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

    let streams = exercise.streams
    const streamIds =
      body.streamIds?.length && body.streamIds.length > 0
        ? body.streamIds
        : streams.filter((s) => s.included_in_plan).map((s) => s.id)

    if (body.streamIds?.length) {
      streams = streams.filter((s) => body.streamIds!.includes(s.id))
    } else {
      streams = streams.filter((s) => s.included_in_plan)
    }

    const inputHash = hashDetailedPlanInput(
      body.sessionId,
      streamIds,
      exercise.session.roadmap,
      streams
    )
    const snapshot = exercise.session.context_snapshot ?? null

    let fromCache = false
    let plan = body.forceRefresh === true ? null : readCachedDetailedPlan(snapshot, inputHash)

    if (plan) {
      fromCache = true
    } else {
      const ctx = await collectRevenueStreamerContext(supabase, user.id)
      plan = await generateDetailedPlan(exercise.session, streams, ctx, exercise.session.roadmap, {
        userId: user.id,
        route: '/api/modules/revenue-streamer/detailed-plan',
      })
    }

    const nextSnapshot = writeCachedDetailedPlan(snapshot, inputHash, plan)

    await updateSessionFields(supabase, user.id, body.sessionId, {
      detailed_plan: plan,
      status: 'plan',
      context_snapshot: nextSnapshot,
    })

    return NextResponse.json({ plan, sessionId: body.sessionId, fromCache })
  } catch (error) {
    console.error('Revenue Streamer detailed-plan:', error)
    const missing = isMissingRsTable(error)
    return NextResponse.json(
      { error: missing ? RS_MIGRATION_HINT : 'Failed to generate detailed plan' },
      { status: missing ? 409 : 500 }
    )
  }
}
