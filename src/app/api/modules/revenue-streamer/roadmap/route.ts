import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { collectRevenueStreamerContext } from '@/lib/revenue-streamer/context'
import { buildRevenueRoadmap } from '@/lib/revenue-streamer/roadmap'
import {
  isMissingRsTable,
  loadExercise,
  patchStreams,
  RS_MIGRATION_HINT,
  updateSessionFields,
} from '@/lib/revenue-streamer/persist'
import { roadmapSchema } from '@/lib/revenue-streamer/validate'
import {
  hashRoadmapInput,
  readCachedRoadmap,
  writeCachedRoadmap,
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
    const body = roadmapSchema.parse(await request.json())
    const exercise = await loadExercise(supabase, user.id, body.sessionId)
    if (!exercise) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    const selected = exercise.streams.filter((s) => body.streamIds.includes(s.id))
    if (selected.length === 0) {
      return NextResponse.json({ error: 'No streams selected' }, { status: 400 })
    }

    const ctx = await collectRevenueStreamerContext(supabase, user.id)
    const goalRevenue =
      body.goalRevenueUsd !== undefined ? body.goalRevenueUsd : exercise.session.goal_revenue_usd
    const goalMonths =
      body.goalMonths !== undefined ? body.goalMonths : exercise.session.goal_months

    const inputHash = hashRoadmapInput(body.streamIds, goalRevenue, goalMonths, selected)
    const snapshot = exercise.session.context_snapshot ?? null

    let fromCache = false
    let roadmap = body.forceRefresh === true ? null : readCachedRoadmap(snapshot, inputHash)

    if (roadmap) {
      fromCache = true
    } else {
      roadmap = await buildRevenueRoadmap(selected, ctx, goalRevenue, goalMonths, {
        userId: user.id,
        route: '/api/modules/revenue-streamer/roadmap',
      })
    }

    const nextSnapshot = writeCachedRoadmap(snapshot, inputHash, roadmap)

    const patches = roadmap.segments.map((seg) => ({
      id: seg.stream_id,
      gantt_start_week: seg.start_week,
      gantt_duration_weeks: seg.duration_weeks,
    }))
    await patchStreams(supabase, user.id, patches)

    await updateSessionFields(supabase, user.id, body.sessionId, {
      roadmap,
      goal_revenue_usd: goalRevenue,
      goal_months: goalMonths,
      status: 'goals',
      context_snapshot: nextSnapshot,
    })

    const refreshed = await loadExercise(supabase, user.id, body.sessionId)
    return NextResponse.json({
      session: refreshed?.session,
      streams: refreshed?.streams ?? [],
      roadmap,
      fromCache,
    })
  } catch (error) {
    console.error('Revenue Streamer roadmap:', error)
    const missing = isMissingRsTable(error)
    return NextResponse.json(
      { error: missing ? RS_MIGRATION_HINT : 'Failed to build roadmap' },
      { status: missing ? 409 : 500 }
    )
  }
}
