import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildRevenuePlanPdf } from '@/lib/revenue-streamer/build-pdf'
import { isMissingRsTable, loadExercise, RS_MIGRATION_HINT } from '@/lib/revenue-streamer/persist'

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
    const sessionId = new URL(request.url).searchParams.get('sessionId')
    if (!sessionId || !UUID_RE.test(sessionId)) {
      return NextResponse.json({ error: 'sessionId required' }, { status: 400 })
    }

    const exercise = await loadExercise(supabase, user.id, sessionId)
    if (!exercise?.session.detailed_plan) {
      return NextResponse.json({ error: 'No detailed plan to export' }, { status: 400 })
    }

    const pdfBytes = await buildRevenuePlanPdf({
      session: exercise.session,
      streams: exercise.streams,
      plan: exercise.session.detailed_plan,
      roadmap: exercise.session.roadmap,
    })

    return new NextResponse(Buffer.from(pdfBytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="revenue-streamer-plan-${sessionId.slice(0, 8)}.pdf"`,
      },
    })
  } catch (error) {
    console.error('Revenue Streamer download:', error)
    const missing = isMissingRsTable(error)
    return NextResponse.json(
      { error: missing ? RS_MIGRATION_HINT : 'PDF export failed' },
      { status: missing ? 409 : 500 }
    )
  }
}
