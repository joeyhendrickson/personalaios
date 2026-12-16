import { randomUUID } from 'crypto'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { analyzeRevenueStream, writeAnalyzeCache } from '@/lib/revenue-streamer/analyze'
import { collectRevenueStreamerContext } from '@/lib/revenue-streamer/context'
import {
  checkRevision,
  loadExercise,
  rsErrorResponse,
  saveExercise,
} from '@/lib/revenue-streamer/persist'
import { reconcilePlanningState } from '@/lib/revenue-streamer/planning-state'
import { reconcileAnalysis, RECONCILE_KEY } from '@/lib/revenue-streamer/reconcile'
import { analyzeSchema } from '@/lib/revenue-streamer/validate'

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
    const body = analyzeSchema.parse(await request.json())
    const exercise = await loadExercise(supabase, user.id, body.sessionId)
    if (!exercise) return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    checkRevision(exercise.session, body.expectedRevision)
    const snapshot = exercise.session.context_snapshot
    const ctx = await collectRevenueStreamerContext(supabase, user.id)

    const analyzed = await analyzeRevenueStream(body.streamText, ctx, {
      logCtx: {
        userId: user.id,
        route: '/api/modules/revenue-streamer/analyze',
      },
      forceRefresh: body.forceRefresh === true,
      contextSnapshot: snapshot,
    })
    const { streams: drafts, recommendedTitle, portfolioSummary, fromCache, modelId } = analyzed

    const merged = reconcileAnalysis(
      exercise.streams,
      drafts,
      recommendedTitle,
      snapshot,
      randomUUID
    )
    const recommendedId = merged.recommendedId ?? exercise.session.recommended_stream_id

    const contextSnapshot = analyzed.analyzeCachePayload
      ? writeAnalyzeCache(snapshot, analyzed.analyzeCachePayload)
      : (snapshot ?? {})

    const mergedSnapshot = {
      ...contextSnapshot,
      [RECONCILE_KEY]: merged.ledger,
      portfolio_summary: portfolioSummary,
      /** Slim metadata only — not full profile / module cache (never sent to OpenAI on analyze). */
      analyze_context_hint: {
        goal_count: ctx.goals.length,
        project_count: ctx.projects.length,
        has_about_snippet: Boolean(ctx.profile_snippet?.trim()),
      },
    }

    const mutation = reconcilePlanningState(
      exercise,
      {
        stream_text: body.streamText,
        status: 'streams',
        recommended_stream_id: recommendedId,
        context_snapshot: mergedSnapshot,
      },
      merged.updates
    )
    const updated = await saveExercise(
      supabase,
      exercise.session,
      mutation.fields,
      mutation.updates
    )

    return NextResponse.json({
      ...updated,
      recommendedStreamId: recommendedId,
      analyze: {
        fromCache,
        portfolioSummary,
        modelId,
        newCount: merged.newCount,
      },
    })
  } catch (error) {
    return rsErrorResponse(error, 'Analysis failed')
  }
}
