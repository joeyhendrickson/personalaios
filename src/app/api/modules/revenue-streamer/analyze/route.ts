import { randomUUID } from 'crypto'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { analyzeRevenueStream, writeAnalyzeCache } from '@/lib/revenue-streamer/analyze'
import { collectRevenueStreamerContext } from '@/lib/revenue-streamer/context'
import {
  isMissingRsTable,
  loadExercise,
  replaceStreams,
  RS_MIGRATION_HINT,
  updateSessionFields,
} from '@/lib/revenue-streamer/persist'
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
    const ctx = await collectRevenueStreamerContext(supabase, user.id)
    const { data: sessionRow } = await supabase
      .from('revenue_streamer_sessions')
      .select('context_snapshot')
      .eq('id', body.sessionId)
      .eq('user_id', user.id)
      .maybeSingle()

    const snapshot = (sessionRow?.context_snapshot as Record<string, unknown> | null) ?? null

    const analyzed = await analyzeRevenueStream(body.streamText, ctx, {
      logCtx: {
        userId: user.id,
        route: '/api/modules/revenue-streamer/analyze',
      },
      forceRefresh: body.forceRefresh === true,
      contextSnapshot: snapshot,
    })
    const { streams: drafts, recommendedTitle, portfolioSummary, fromCache, modelId } = analyzed

    const titleToId = new Map<string, string>()
    const streamInputs = drafts.map((d, i) => {
      const id = randomUUID()
      titleToId.set(d.title.toLowerCase(), id)
      return { draft: d, id, sort: i }
    })

    const inputs = streamInputs.map(({ draft, id, sort }) => {
      const parentId =
        draft.parent_title && titleToId.get(draft.parent_title.toLowerCase().trim())
          ? titleToId.get(draft.parent_title.toLowerCase().trim())!
          : null
      return {
        id,
        title: draft.title,
        description: draft.description,
        kind: draft.kind,
        source: draft.source,
        parent_stream_id: parentId,
        difficulty: draft.difficulty,
        probability: draft.probability,
        value_score: draft.value_score,
        estimated_months: draft.estimated_months,
        estimated_monthly_revenue_usd: draft.estimated_monthly_revenue_usd,
        rationale: draft.rationale,
        selected: true,
        included_in_plan: true,
        sort_order: sort,
      }
    })

    const recommendedId =
      titleToId.get(recommendedTitle.toLowerCase().trim()) ?? inputs[0]?.id ?? null

    const streams = await replaceStreams(supabase, user.id, body.sessionId, inputs)

    const contextSnapshot = analyzed.analyzeCachePayload
      ? writeAnalyzeCache(snapshot, analyzed.analyzeCachePayload)
      : (snapshot ?? {})

    const mergedSnapshot = {
      ...contextSnapshot,
      portfolio_summary: portfolioSummary,
      /** Slim metadata only — not full profile / module cache (never sent to OpenAI on analyze). */
      analyze_context_hint: {
        goal_count: ctx.goals.length,
        project_count: ctx.projects.length,
        has_about_snippet: Boolean(ctx.profile_snippet?.trim()),
      },
    }

    await updateSessionFields(supabase, user.id, body.sessionId, {
      stream_text: body.streamText,
      status: 'streams',
      recommended_stream_id: recommendedId,
      context_snapshot: mergedSnapshot,
    })
    const exercise = await loadExercise(supabase, user.id, body.sessionId)

    return NextResponse.json({
      session: exercise?.session,
      streams,
      recommendedStreamId: recommendedId,
      analyze: {
        fromCache,
        portfolioSummary,
        modelId,
      },
    })
  } catch (error) {
    console.error('Revenue Streamer analyze:', error)
    const missing = isMissingRsTable(error)
    return NextResponse.json(
      { error: missing ? RS_MIGRATION_HINT : 'Analysis failed' },
      { status: missing ? 409 : 500 }
    )
  }
}
