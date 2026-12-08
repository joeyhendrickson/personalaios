import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { collectRevenueStreamerContext } from '@/lib/revenue-streamer/context'
import {
  isMissingRsTable,
  loadExercise,
  RS_MIGRATION_HINT,
  updateStreamActionPlan,
} from '@/lib/revenue-streamer/persist'
import { generateStreamActionPlan } from '@/lib/revenue-streamer/stream-plan'
import { streamPlanSchema } from '@/lib/revenue-streamer/validate'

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

    const stream = exercise.streams.find((s) => s.id === body.streamId)
    if (!stream) {
      return NextResponse.json({ error: 'Stream not found' }, { status: 404 })
    }

    const ctx = await collectRevenueStreamerContext(supabase, user.id)
    const plan = await generateStreamActionPlan(stream, exercise.session.stream_text, ctx)
    await updateStreamActionPlan(supabase, user.id, body.streamId, plan)

    return NextResponse.json({ streamId: body.streamId, actionPlan: plan })
  } catch (error) {
    console.error('Revenue Streamer stream-plan:', error)
    const missing = isMissingRsTable(error)
    return NextResponse.json(
      { error: missing ? RS_MIGRATION_HINT : 'Failed to generate plan' },
      { status: missing ? 409 : 500 }
    )
  }
}
