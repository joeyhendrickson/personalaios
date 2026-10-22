import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  createSession,
  FTA_MIGRATION_HINT,
  isMissingFtaTable,
  loadExercise,
  loadLatestSession,
  loadLifeContext,
  upsertExercise,
} from '@/lib/fears-to-action/persist'
import { saveExerciseSchema } from '@/lib/fears-to-action/validate'

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const [latest, context] = await Promise.all([
      loadLatestSession(supabase, user.id),
      loadLifeContext(supabase, user.id),
    ])
    const exercise = latest ? await loadExercise(supabase, user.id, latest.id) : null
    return NextResponse.json({
      session: exercise?.session ?? null,
      fears: exercise?.fears ?? [],
      actions: exercise?.actions ?? [],
      goals: context.goals,
      projects: context.projects,
      vision: context.vision,
    })
  } catch (error) {
    console.error('Fears to Action GET:', error)
    const missing = isMissingFtaTable(error)
    return NextResponse.json(
      { error: missing ? FTA_MIGRATION_HINT : 'Failed to load exercise' },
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
    const body = saveExerciseSchema.parse(await request.json())
    let sessionId = body.sessionId

    if (body.startNew || !sessionId) {
      const session = await createSession(supabase, user.id)
      sessionId = session.id
      if (!body.fears && !body.actions) {
        const context = await loadLifeContext(supabase, user.id)
        return NextResponse.json({
          session,
          fears: [],
          actions: [],
          goals: context.goals,
          projects: context.projects,
          vision: context.vision,
        })
      }
    }

    const saved = await upsertExercise(
      supabase,
      user.id,
      sessionId,
      body.status,
      body.fears,
      body.actions
    )
    const context = await loadLifeContext(supabase, user.id)
    return NextResponse.json({
      ...saved,
      goals: context.goals,
      projects: context.projects,
      vision: context.vision,
    })
  } catch (error) {
    console.error('Fears to Action POST:', error)
    const missing = isMissingFtaTable(error)
    return NextResponse.json(
      {
        error: missing
          ? FTA_MIGRATION_HINT
          : error instanceof Error
            ? error.message
            : 'Failed to save exercise',
      },
      { status: missing ? 409 : 400 }
    )
  }
}
