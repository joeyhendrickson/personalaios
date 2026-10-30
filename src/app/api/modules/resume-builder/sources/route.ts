import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  MAX_RESUME_SOURCES,
  MAX_RESUME_UPLOAD_BYTES,
  MIN_RESUME_SOURCE_WORDS,
} from '@/lib/resume-builder/constants'
import {
  isMissingResumeBuilderTable,
  isResumeParseUserError,
  messageFromUnknown,
} from '@/lib/resume-builder/errors'
import {
  countSources,
  deleteSource,
  insertSource,
  listSources,
  RB_MIGRATION_HINT,
} from '@/lib/resume-builder/persist'
import { extractPdfText } from '@/lib/resume-builder/extract-pdf'
import {
  countWords,
  isResumeUploadFileName,
  parseResumeUploadFromFile,
  parseResumeUploadPasted,
} from '@/lib/resume-builder/parse-upload'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const existing = await countSources(supabase, user.id)
    if (existing >= MAX_RESUME_SOURCES) {
      return NextResponse.json(
        {
          error: `You can store up to ${MAX_RESUME_SOURCES} resume copies. Remove one to add another.`,
        },
        { status: 400 }
      )
    }

    const formData = await request.formData()
    const pasted = formData.get('content')
    const titleOverride = String(formData.get('title') ?? '').trim()
    const file = formData.get('file')

    let fileName = 'pasted-resume.txt'
    let contentText = ''

    if (typeof pasted === 'string' && pasted.trim()) {
      contentText = parseResumeUploadPasted(pasted)
      fileName = titleOverride ? `${titleOverride}.txt` : fileName
    } else if (file instanceof File) {
      if (file.size > MAX_RESUME_UPLOAD_BYTES) {
        return NextResponse.json({ error: 'File is too large (max 5 MB).' }, { status: 400 })
      }
      if (!isResumeUploadFileName(file.name)) {
        return NextResponse.json(
          {
            error:
              'Unsupported file type. Use .txt, .md, .html, .pdf, .doc, or .docx — or paste your resume text.',
          },
          { status: 400 }
        )
      }
      fileName = file.name
      const buffer = Buffer.from(await file.arrayBuffer())
      contentText = await parseResumeUploadFromFile(file.name, buffer, extractPdfText)
    } else {
      return NextResponse.json({ error: 'Upload a file or paste resume text.' }, { status: 400 })
    }

    const wordCount = countWords(contentText)
    if (wordCount < MIN_RESUME_SOURCE_WORDS) {
      return NextResponse.json(
        {
          error: `Resume text is too short (${wordCount} words). Add at least ${MIN_RESUME_SOURCE_WORDS} words so the AI has enough to work with.`,
        },
        { status: 400 }
      )
    }

    const title =
      titleOverride ||
      fileName
        .replace(/\.[^.]+$/, '')
        .replace(/[-_]+/g, ' ')
        .trim() ||
      `Resume ${existing + 1}`

    const source = await insertSource(supabase, user.id, {
      title,
      file_name: fileName,
      content_text: contentText,
      word_count: wordCount,
      sort_order: existing,
    })

    const sources = await listSources(supabase, user.id)
    return NextResponse.json({ source, sources })
  } catch (error) {
    console.error('[resume-builder/sources POST]', error)
    const missing = isMissingResumeBuilderTable(error)
    const message = missing
      ? RB_MIGRATION_HINT
      : messageFromUnknown(error, 'Failed to upload resume')
    const status = missing ? 409 : isResumeParseUserError(message) ? 400 : 500
    return NextResponse.json({ error: message }, { status })
  }
}

export async function DELETE(request: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const sourceId = new URL(request.url).searchParams.get('id')
    if (!sourceId) {
      return NextResponse.json({ error: 'Source id is required' }, { status: 400 })
    }
    await deleteSource(supabase, user.id, sourceId)
    const sources = await listSources(supabase, user.id)
    return NextResponse.json({ sources })
  } catch (error) {
    console.error('[resume-builder/sources DELETE]', error)
    const missing = isMissingResumeBuilderTable(error)
    return NextResponse.json(
      { error: missing ? RB_MIGRATION_HINT : 'Failed to delete resume' },
      { status: missing ? 409 : 500 }
    )
  }
}
