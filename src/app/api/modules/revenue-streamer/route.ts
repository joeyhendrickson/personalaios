import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { collectRevenueStreamerContext } from '@/lib/revenue-streamer/context'
import {
  checkRevision,
  createSession,
  loadExercise,
  loadLatestSession,
  loadSessionList,
  rsErrorResponse,
  RsRequestError,
  saveExercise,
  type RsSessionFields,
} from '@/lib/revenue-streamer/persist'
import { reconcilePlanningState } from '@/lib/revenue-streamer/planning-state'
import { recordStreamOverrides } from '@/lib/revenue-streamer/reconcile'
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
    if (requestedId && !UUID_RE.test(requestedId)) {
      return NextResponse.json({ error: 'Invalid sessionId' }, { status: 400 })
    }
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
    return rsErrorResponse(error, 'Failed to load session')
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
    const updates = body.streams ?? []
    const removed = body.removeStreamIds ?? []
    const ids = new Set(updates.map((s) => s.id))
    if (
      [body.startNew, body.archiveSession, body.reopenSession].filter(Boolean).length > 1 ||
      ids.size !== updates.length ||
      removed.some((id) => ids.has(id))
    ) {
      throw new RsRequestError('Conflicting session changes', 400)
    }
    if (!body.sessionId && (body.archiveSession || body.reopenSession || removed.length)) {
      throw new RsRequestError('sessionId required', 400)
    }
    const exercise =
      body.startNew || !body.sessionId
        ? { session: await createSession(supabase, user.id), streams: [] }
        : await loadExercise(supabase, user.id, body.sessionId)
    if (!exercise) throw new RsRequestError('Session not found', 404)
    checkRevision(exercise.session, body.expectedRevision)
    if (
      body.status === 'complete' &&
      exercise.session.status !== 'complete' &&
      !exercise.session.plan_committed_at
    ) {
      throw new RsRequestError(
        'Add the plan to the dashboard before marking the session complete.',
        400
      )
    }
    const knownIds = new Set(exercise.streams.map((s) => s.id))
    if (removed.some((id) => !knownIds.has(id))) throw new RsRequestError('Stream not found', 404)
    // Older clients may send a full array. Omission is never permission to delete a row.
    if (new Set([...knownIds, ...ids].filter((id) => !removed.includes(id))).size > 60) {
      throw new RsRequestError('This session can hold up to 60 streams.', 400)
    }
    const patch: RsSessionFields = {}
    if (body.reopenSession && exercise.session.completed_at !== null) patch.completed_at = null
    if (body.status) patch.status = body.status
    if (body.streamText !== undefined) patch.stream_text = body.streamText
    if (body.goalRevenueUsd !== undefined) patch.goal_revenue_usd = body.goalRevenueUsd
    if (body.goalMonths !== undefined) patch.goal_months = body.goalMonths
    if (body.minutesSpent !== undefined) patch.minutes_spent = body.minutesSpent
    if (updates.length || removed.length) {
      patch.context_snapshot = recordStreamOverrides(
        exercise.session.context_snapshot,
        exercise.streams,
        updates,
        removed
      )
    }
    if (
      exercise.session.recommended_stream_id &&
      removed.includes(exercise.session.recommended_stream_id)
    ) {
      const roots = [...exercise.streams.filter((s) => !ids.has(s.id)), ...updates].filter(
        (s) => !s.parent_stream_id && !removed.includes(s.id)
      )
      const rank = (s: (typeof roots)[number]) =>
        s.value_score * s.probability - s.difficulty * 0.55
      patch.recommended_stream_id = roots.sort((a, b) => rank(b) - rank(a))[0]?.id ?? null
    }
    const changed =
      Object.keys(patch).length || updates.length || removed.length || body.archiveSession
    const mutation = reconcilePlanningState(exercise, patch, updates, removed)
    const saved = changed
      ? await saveExercise(
          supabase,
          exercise.session,
          mutation.fields,
          mutation.updates,
          removed,
          body.archiveSession
        )
      : exercise
    if (!body.startNew && !body.archiveSession && !body.reopenSession && body.sessionId) {
      return NextResponse.json(saved)
    }
    const [history, lifeContext] = await Promise.all([
      loadSessionList(supabase, user.id),
      collectRevenueStreamerContext(supabase, user.id),
    ])
    if (body.archiveSession) scheduleRevenueStreamerRagSync(user.id)
    return NextResponse.json({
      ...saved,
      history,
      lifeContext,
      ...(body.archiveSession ? { archivedSessionId: exercise.session.id } : {}),
    })
  } catch (error) {
    return rsErrorResponse(error, 'Failed to save session')
  }
}
