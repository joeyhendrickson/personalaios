import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildResumeDocx } from '@/lib/resume-builder/build-docx'
import { buildResumePdf, ResumePdfCharacterError } from '@/lib/resume-builder/build-pdf'
import { resumeDownloadFileName } from '@/lib/resume-builder/download-filename'
import {
  isMissingResumeBuilderTable,
  loadGeneration,
  RB_MIGRATION_HINT,
} from '@/lib/resume-builder/persist'
import { reviewedResumeSchema } from '@/lib/resume-builder/validate'
import { MAX_REVIEWED_RESUME_BYTES } from '@/lib/resume-builder/constants'

type RouteContext = { params: Promise<{ id: string }> }

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request: Request, context: RouteContext) {
  return download(request, context, false)
}

export async function POST(request: Request, context: RouteContext) {
  return download(request, context, true)
}

async function download(request: Request, context: RouteContext, useReview: boolean) {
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
    const isWord = ['docx', 'word', 'doc'].includes(format)
    if (!isWord && format !== 'pdf') {
      return NextResponse.json({ error: 'Unsupported format. Use pdf or docx.' }, { status: 400 })
    }

    let doc = generation.resume_document
    if (useReview) {
      // The request is the exact snapshot the user reviewed, independent of concurrent saves.
      const body = await request.text()
      if (Buffer.byteLength(body) > MAX_REVIEWED_RESUME_BYTES) {
        return NextResponse.json(
          { error: 'The reviewed resume is too large to export.' },
          { status: 413 }
        )
      }
      let payload
      try {
        payload = JSON.parse(body)
      } catch {
        return NextResponse.json({ error: 'Invalid reviewed resume.' }, { status: 400 })
      }
      const parsed = reviewedResumeSchema.safeParse(payload?.resume_document)
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'The reviewed resume contains invalid or missing text.' },
          { status: 400 }
        )
      }
      doc = parsed.data
    }
    const role = generation.target_role

    if (isWord) {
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
    if (error instanceof ResumePdfCharacterError) {
      return NextResponse.json({ error: error.message }, { status: 422 })
    }
    console.error('[resume-builder/download]', error)
    const missing = isMissingResumeBuilderTable(error)
    return NextResponse.json(
      { error: missing ? RB_MIGRATION_HINT : 'Failed to build resume file' },
      { status: missing ? 409 : 500 }
    )
  }
}
