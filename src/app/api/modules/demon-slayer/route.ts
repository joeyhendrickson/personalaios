import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { collectDemonSlayerContext } from '@/lib/demon-slayer/context'
import {
  createSession,
  DS_MIGRATION_HINT,
  isMissingDsTable,
  listSessions,
  loadLatestSession,
  loadSession,
  upsertSessionProgress,
} from '@/lib/demon-slayer/persist'
import type { DsStep } from '@/lib/demon-slayer/types'
import { saveSessionSchema } from '@/lib/demon-slayer/validate'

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

    const [{ context, habits }, sessions] = await Promise.all([
      collectDemonSlayerContext(supabase, user.id),
      listSessions(supabase, user.id),
    ])

    const session = sessionId
      ? await loadSession(supabase, user.id, sessionId)
      : await loadLatestSession(supabase, user.id)

    if (sessionId && !session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    return NextResponse.json({
      session,
      sessions,
      context,
      habits,
    })
  } catch (error) {
    console.error('Demon Slayer GET:', error)
    const missing = isMissingDsTable(error)
    return NextResponse.json(
      { error: missing ? DS_MIGRATION_HINT : 'Failed to load Demon Slayer' },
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
    const { context, habits } = await collectDemonSlayerContext(supabase, user.id)

    if (body.startNew || !body.sessionId) {
      const session = await createSession(supabase, user.id, context)
      const sessions = await listSessions(supabase, user.id)
      return NextResponse.json({ session, sessions, context, habits })
    }

    const existing = await loadSession(supabase, user.id, body.sessionId!)
    if (!existing) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    const status = (body.status ?? existing.status) as DsStep
    const session = await upsertSessionProgress(
      supabase,
      user.id,
      existing.id,
      status,
      body.phaseData ?? {},
      existing
    )

    const sessions = await listSessions(supabase, user.id)
    return NextResponse.json({ session, sessions, context, habits })
  } catch (error) {
    console.error('Demon Slayer POST:', error)
    const missing = isMissingDsTable(error)
    return NextResponse.json(
      {
        error: missing
          ? DS_MIGRATION_HINT
          : error instanceof Error
            ? error.message
            : 'Failed to save',
      },
      { status: missing ? 409 : 400 }
    )
  }
}
