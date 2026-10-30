import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildResumeDocx } from '@/lib/resume-builder/build-docx'
import { buildResumePdf } from '@/lib/resume-builder/build-pdf'
import { resumeDownloadFileName } from '@/lib/resume-builder/download-filename'
import {
  isMissingResumeBuilderTable,
  loadGeneration,
  RB_MIGRATION_HINT,
} from '@/lib/resume-builder/persist'

type RouteContext = { params: Promise<{ id: string }> }

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request: Request, context: RouteContext) {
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

    const format = new URL(request.url).searchParams.get('format')?.toLowerCase() ?? 'pdf'
    const doc = generation.resume_document
    const role = generation.target_role

    if (format === 'docx' || format === 'word' || format === 'doc') {
      const docxBytes = await buildResumeDocx(doc, role)
      const fileName = resumeDownloadFileName(doc, role, 'docx')
      return new NextResponse(Buffer.from(docxBytes), {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'Content-Disposition': `attachment; filename="${fileName}"`,
          'Cache-Control': 'private, no-store',
        },
      })
    }

    if (format !== 'pdf') {
      return NextResponse.json({ error: 'Unsupported format. Use pdf or docx.' }, { status: 400 })
    }

    const pdfBytes = await buildResumePdf(doc, role)
    const fileName = resumeDownloadFileName(doc, role, 'pdf')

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
      { error: missing ? RB_MIGRATION_HINT : 'Failed to build resume file' },
      { status: missing ? 409 : 500 }
    )
  }
}
