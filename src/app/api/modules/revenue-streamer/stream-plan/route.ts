import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { collectRevenueStreamerContext } from '@/lib/revenue-streamer/context'
import {
  checkRevision,
  loadExercise,
  rsErrorResponse,
  saveExercise,
} from '@/lib/revenue-streamer/persist'
import { generateStreamActionPlan } from '@/lib/revenue-streamer/stream-plan'
import { streamPlanSchema } from '@/lib/revenue-streamer/validate'
import {
  hashStreamPlanInput,
  readCachedStreamPlan,
  writeCachedStreamPlan,
} from '@/lib/revenue-streamer/rs-session-cache'
import { reconcilePlanningState } from '@/lib/revenue-streamer/planning-state'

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
    const body = streamPlanSchema.parse(await request.json())
    const exercise = await loadExercise(supabase, user.id, body.sessionId)
    if (!exercise) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    checkRevision(exercise.session, body.expectedRevision)
    const stream = exercise.streams.find((s) => s.id === body.streamId)
    if (!stream) {
      return NextResponse.json({ error: 'Stream not found' }, { status: 404 })
    }

    const inputHash = hashStreamPlanInput(stream, exercise.session.stream_text)
    const snapshot = exercise.session.context_snapshot ?? null

    const cached = body.forceRefresh
      ? null
      : readCachedStreamPlan(snapshot, body.streamId, inputHash)
    if (cached && stream.action_plan) {
      return NextResponse.json({
        ...exercise,
        streamId: body.streamId,
        actionPlan: cached,
        fromCache: true,
      })
    }
    const plan =
      cached ??
      (await generateStreamActionPlan(
        stream,
        exercise.session.stream_text,
        await collectRevenueStreamerContext(supabase, user.id),
        { userId: user.id, route: '/api/modules/revenue-streamer/stream-plan' }
      ))
    const nextSnapshot = writeCachedStreamPlan(snapshot, body.streamId, inputHash, plan)
    const mutation = reconcilePlanningState(exercise, { context_snapshot: nextSnapshot }, [
      { id: body.streamId, action_plan: plan },
    ])
    const updated = await saveExercise(
      supabase,
      exercise.session,
      mutation.fields,
      mutation.updates
    )
    return NextResponse.json({
      ...updated,
      streamId: body.streamId,
      actionPlan: plan,
      fromCache: !!cached,
    })
  } catch (error) {
    return rsErrorResponse(error, 'Failed to generate plan')
  }
}
