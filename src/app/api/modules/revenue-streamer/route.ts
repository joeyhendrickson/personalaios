import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { collectRevenueStreamerContext } from '@/lib/revenue-streamer/context'
import {
  createSession,
  isMissingRsTable,
  loadExercise,
  loadLatestSession,
  loadSessionList,
  replaceStreams,
  RS_MIGRATION_HINT,
  updateSessionFields,
} from '@/lib/revenue-streamer/persist'
import { scheduleRevenueStreamerRagSync } from '@/lib/revenue-streamer/schedule-rag-sync'
import { saveSessionSchema } from '@/lib/revenue-streamer/validate'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function GET(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const requestedId = new URL(request.url).searchParams.get('sessionId')
    const sessionId = requestedId && UUID_RE.test(requestedId) ? requestedId : null
    const [requested, latest, history, lifeContext] = await Promise.all([
      sessionId ? loadExercise(supabase, user.id, sessionId) : Promise.resolve(null),
      sessionId ? Promise.resolve(null) : loadLatestSession(supabase, user.id),
      loadSessionList(supabase, user.id),
      collectRevenueStreamerContext(supabase, user.id),
    ])

    const exercise = requested ?? (latest ? await loadExercise(supabase, user.id, latest.id) : null)
    if (sessionId && !requested) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    return NextResponse.json({
      session: exercise?.session ?? null,
      streams: exercise?.streams ?? [],
      history,
      lifeContext,
    })
  } catch (error) {
    console.error('Revenue Streamer GET:', error)
    const missing = isMissingRsTable(error)
    return NextResponse.json(
      { error: missing ? RS_MIGRATION_HINT : 'Failed to load session' },
      { status: missing ? 409 : 500 }
    )
  }
}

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
    const body = saveSessionSchema.parse(await request.json())

    if (body.reopenSession) {
      if (!body.sessionId) {
        return NextResponse.json({ error: 'sessionId required to reopen' }, { status: 400 })
      }
      const sessionId = body.sessionId
      await updateSessionFields(supabase, user.id, sessionId, { completed_at: null })
      const exercise = await loadExercise(supabase, user.id, sessionId)
      if (!exercise) {
        return NextResponse.json({ error: 'Session not found' }, { status: 404 })
      }
      const [history, lifeContext] = await Promise.all([
        loadSessionList(supabase, user.id),
        collectRevenueStreamerContext(supabase, user.id),
      ])
      return NextResponse.json({
        session: exercise.session,
        streams: exercise.streams,
        history,
        lifeContext,
      })
    }

    if (body.archiveSession) {
      if (!body.sessionId) {
        return NextResponse.json({ error: 'sessionId required to save' }, { status: 400 })
      }
      const archiveId = body.sessionId
      const archivePatch: Parameters<typeof updateSessionFields>[3] = {
        completed_at: new Date().toISOString(),
      }
      if (body.streamText !== undefined) archivePatch.stream_text = body.streamText
      if (body.status) archivePatch.status = body.status
      if (body.goalRevenueUsd !== undefined) archivePatch.goal_revenue_usd = body.goalRevenueUsd
      if (body.goalMonths !== undefined) archivePatch.goal_months = body.goalMonths
      if (body.minutesSpent !== undefined) archivePatch.minutes_spent = body.minutesSpent

      const archived =
        Object.keys(archivePatch).length > 0
          ? await updateSessionFields(supabase, user.id, archiveId, archivePatch)
          : (await loadExercise(supabase, user.id, archiveId))?.session
      if (!archived) {
        return NextResponse.json({ error: 'Session not found' }, { status: 404 })
      }
      if (body.streams) {
        await replaceStreams(supabase, user.id, archiveId, body.streams)
      }

      const session = await createSession(supabase, user.id)
      const [history, lifeContext] = await Promise.all([
        loadSessionList(supabase, user.id),
        collectRevenueStreamerContext(supabase, user.id),
      ])
      scheduleRevenueStreamerRagSync(user.id)
      return NextResponse.json({
        session,
        streams: [],
        history,
        lifeContext,
        archivedSessionId: archiveId,
      })
    }

    let sessionId = body.sessionId

    if (body.startNew || !sessionId) {
      const session = await createSession(supabase, user.id)
      sessionId = session.id
      if (!body.streams && body.streamText === undefined && !body.status) {
        const [history, lifeContext] = await Promise.all([
          loadSessionList(supabase, user.id),
          collectRevenueStreamerContext(supabase, user.id),
        ])
        return NextResponse.json({
          session,
          streams: [],
          history,
          lifeContext,
        })
      }
    }

    if (!sessionId) {
      return NextResponse.json({ error: 'sessionId required' }, { status: 400 })
    }

    const patch: Parameters<typeof updateSessionFields>[3] = {}
    if (body.status) patch.status = body.status
    if (body.streamText !== undefined) patch.stream_text = body.streamText
    if (body.goalRevenueUsd !== undefined) patch.goal_revenue_usd = body.goalRevenueUsd
    if (body.goalMonths !== undefined) patch.goal_months = body.goalMonths

    const session =
      Object.keys(patch).length > 0
        ? await updateSessionFields(supabase, user.id, sessionId, patch)
        : (await loadExercise(supabase, user.id, sessionId))?.session

    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    let streams = (await loadExercise(supabase, user.id, sessionId))?.streams ?? []
    if (body.streams) {
      streams = await replaceStreams(supabase, user.id, sessionId, body.streams)
    }

    let sessionOut = (await loadExercise(supabase, user.id, sessionId))?.session ?? session
    if (body.streams && sessionOut?.recommended_stream_id) {
      const recommendedStillPresent = streams.some(
        (s) => s.id === sessionOut!.recommended_stream_id
      )
      if (!recommendedStillPresent) {
        const roots = streams.filter((s) => !s.parent_stream_id)
        const nextRecommended = [...roots].sort(
          (a, b) =>
            b.value_score * b.probability -
            b.difficulty * 0.55 -
            (a.value_score * a.probability - a.difficulty * 0.55)
        )[0]
        sessionOut = await updateSessionFields(supabase, user.id, sessionId, {
          recommended_stream_id: nextRecommended?.id ?? null,
        })
      }
    }

    const [history, lifeContext] = await Promise.all([
      loadSessionList(supabase, user.id),
      collectRevenueStreamerContext(supabase, user.id),
    ])

    return NextResponse.json({
      session: sessionOut,
      streams,
      history,
      lifeContext,
    })
  } catch (error) {
    console.error('Revenue Streamer POST:', error)
    const missing = isMissingRsTable(error)
    return NextResponse.json(
      { error: missing ? RS_MIGRATION_HINT : 'Failed to save session' },
      { status: missing ? 409 : 500 }
    )
  }
}
