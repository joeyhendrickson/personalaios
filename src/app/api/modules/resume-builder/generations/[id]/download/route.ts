import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildResumePdf, resumeDownloadFileName } from '@/lib/resume-builder/build-pdf'
import {
  isMissingResumeBuilderTable,
  loadGeneration,
  RB_MIGRATION_HINT,
} from '@/lib/resume-builder/persist'

type RouteContext = { params: Promise<{ id: string }> }

export async function GET(_request: Request, context: RouteContext) {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { id } = await context.params
    const generation = await loadGeneration(supabase, user.id, id)
    if (!generation) {
      return NextResponse.json({ error: 'Resume not found' }, { status: 404 })
    }

    const pdfBytes = await buildResumePdf(generation.resume_document, generation.target_role)
    const fileName = resumeDownloadFileName(generation.resume_document, generation.target_role)

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (error) {
    console.error('[resume-builder/download GET]', error)
    const missing = isMissingResumeBuilderTable(error)
    return NextResponse.json(
      { error: missing ? RB_MIGRATION_HINT : 'Failed to build PDF' },
      { status: missing ? 409 : 500 }
    )
  }
}
