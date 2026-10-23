import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  createSession,
  FTA_MIGRATION_HINT,
  isMissingFtaTable,
  loadExercise,
  loadExerciseBundle,
  loadLatestSession,
  upsertExercise,
} from '@/lib/fears-to-action/persist'
import { saveExerciseSchema } from '@/lib/fears-to-action/validate'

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
    const [requested, latest, bundle] = await Promise.all([
      sessionId ? loadExercise(supabase, user.id, sessionId) : Promise.resolve(null),
      sessionId ? Promise.resolve(null) : loadLatestSession(supabase, user.id),
      loadExerciseBundle(supabase, user.id),
    ])
    const exercise = requested ?? (latest ? await loadExercise(supabase, user.id, latest.id) : null)
    if (sessionId && !requested) {
      return NextResponse.json({ error: 'Exercise not found' }, { status: 404 })
    }
    return NextResponse.json({
      session: exercise?.session ?? null,
      fears: exercise?.fears ?? [],
      actions: exercise?.actions ?? [],
      ...bundle,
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
        const bundle = await loadExerciseBundle(supabase, user.id)
        return NextResponse.json({
          session,
          fears: [],
          actions: [],
          ...bundle,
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
    const bundle = await loadExerciseBundle(supabase, user.id)
    return NextResponse.json({
      ...saved,
      ...bundle,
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
