import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildRevenuePlanPdf } from '@/lib/revenue-streamer/build-pdf'
import { checkRevision, loadExercise, rsErrorResponse } from '@/lib/revenue-streamer/persist'
import { currentDetailedPlan } from '@/lib/revenue-streamer/planning-state'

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
    const params = new URL(request.url).searchParams
    const sessionId = params.get('sessionId')
    if (!sessionId || !UUID_RE.test(sessionId)) {
      return NextResponse.json({ error: 'sessionId required' }, { status: 400 })
    }

    const exercise = await loadExercise(supabase, user.id, sessionId)
    if (!exercise) return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    const expected = params.get('revision')
    if (expected !== null) checkRevision(exercise.session, Number(expected))
    const plan = currentDetailedPlan(exercise)
    if (!plan) {
      return NextResponse.json(
        { error: 'Generate a current detailed plan before exporting.' },
        { status: 409 }
      )
    }

    const pdfBytes = await buildRevenuePlanPdf({
      session: exercise.session,
      streams: exercise.streams,
      plan,
      roadmap: exercise.session.roadmap?.scenario ? exercise.session.roadmap : null,
    })

    return new NextResponse(Buffer.from(pdfBytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Cache-Control': 'private, no-store',
        'Content-Disposition': `attachment; filename="revenue-streamer-plan-${sessionId.slice(0, 8)}.pdf"`,
      },
    })
  } catch (error) {
    return rsErrorResponse(error, 'PDF export failed')
  }
}
