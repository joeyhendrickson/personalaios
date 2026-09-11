import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  ABOUT_ME_SOURCE_TYPES,
  MAX_ABOUT_ME_DOCUMENTS,
  MAX_ABOUT_ME_UPLOAD_BYTES,
  MIN_ABOUT_ME_WORDS,
} from '@/lib/about-me/constants'
import {
  countWords,
  inferAboutMeSourceType,
  isAcceptedFileName,
  parseUploadedSampleContent,
} from '@/lib/about-me/parse'
import { deleteAboutMeCorpusForDocument, syncAboutMeCorpusToPinecone } from '@/lib/about-me/sync'
import { refreshUserContextCache } from '@/lib/ai-context/cache-generator'

function scheduleContextRefresh(userId: string) {
  void refreshUserContextCache(userId).catch((err) =>
    console.error('[about-me/documents] context cache refresh failed', err)
  )
}

async function requireUser() {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error || !user) return { supabase, user: null as null }
  return { supabase, user }
}

async function resyncCorpus(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { data: documents } = await supabase
    .from('about_me_documents')
    .select('id, source_type, content_text, file_name, title')
    .eq('user_id', userId)

  await syncAboutMeCorpusToPinecone({
    userId,
    documents: documents ?? [],
  })
}

export async function GET() {
  try {
    const { supabase, user } = await requireUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: documents, error } = await supabase
      .from('about_me_documents')
      .select('id, source_type, title, file_name, word_count, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const totalWords = (documents ?? []).reduce((sum, d) => sum + (d.word_count ?? 0), 0)

    return NextResponse.json({
      documents: documents ?? [],
      totalWords,
      documentCount: documents?.length ?? 0,
    })
  } catch (error) {
    console.error('[about-me/documents GET]', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { count } = await supabase
      .from('about_me_documents')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)

    if ((count ?? 0) >= MAX_ABOUT_ME_DOCUMENTS) {
      return NextResponse.json(
        { error: `Maximum ${MAX_ABOUT_ME_DOCUMENTS} About Me documents allowed` },
        { status: 400 }
      )
    }

    const contentType = request.headers.get('content-type') || ''
    let fileName = 'pasted-notes.txt'
    let raw = ''
    let sourceTypeRaw: string | null = null
    let title: string | null = null
    let originalSize = 0

    if (contentType.includes('application/json')) {
      const body = (await request.json()) as {
        content_text?: string
        title?: string
        source_type?: string
      }
      raw = (body.content_text || '').trim()
      title = body.title?.trim() || null
      sourceTypeRaw = body.source_type ?? null
      fileName = title ? `${title.replace(/[^\w\s-]+/g, '').slice(0, 48) || 'notes'}.txt` : fileName
      originalSize = raw.length
    } else {
      const formData = await request.formData()
      const file = formData.get('file') as File | null
      sourceTypeRaw = (formData.get('source_type') as string | null) ?? null
      title = ((formData.get('title') as string | null) ?? '').trim() || null

      if (!file) {
        return NextResponse.json({ error: 'No file provided' }, { status: 400 })
      }
      if (!isAcceptedFileName(file.name)) {
        return NextResponse.json(
          { error: 'Unsupported file type. Use .txt, .md, .json, .csv, or .html' },
          { status: 400 }
        )
      }
      if (file.size > MAX_ABOUT_ME_UPLOAD_BYTES) {
        return NextResponse.json({ error: 'File exceeds 5 MB limit' }, { status: 400 })
      }
      fileName = file.name
      originalSize = file.size
      raw = await file.text()
    }

    const contentText = parseUploadedSampleContent(fileName, raw)
    const wordCount = countWords(contentText)

    if (wordCount < MIN_ABOUT_ME_WORDS) {
      return NextResponse.json(
        { error: `Add at least ${MIN_ABOUT_ME_WORDS} words so the Advisor can use this.` },
        { status: 400 }
      )
    }

    const sourceType = inferAboutMeSourceType(fileName, sourceTypeRaw)
    if (!(ABOUT_ME_SOURCE_TYPES as readonly string[]).includes(sourceType)) {
      return NextResponse.json({ error: 'Invalid source type' }, { status: 400 })
    }

    const { data: document, error: insertError } = await supabase
      .from('about_me_documents')
      .insert({
        user_id: user.id,
        source_type: sourceType,
        title: title || fileName,
        file_name: fileName,
        content_text: contentText,
        word_count: wordCount,
        metadata: { original_size: originalSize },
      })
      .select('id, source_type, title, file_name, word_count, created_at')
      .single()

    if (insertError || !document) {
      return NextResponse.json({ error: insertError?.message ?? 'Insert failed' }, { status: 500 })
    }

    await resyncCorpus(supabase, user.id)
    scheduleContextRefresh(user.id)

    return NextResponse.json({ document })
  } catch (error) {
    console.error('[about-me/documents POST]', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { supabase, user } = await requireUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const id = request.nextUrl.searchParams.get('id')
    if (!id) {
      return NextResponse.json({ error: 'Missing document id' }, { status: 400 })
    }

    await deleteAboutMeCorpusForDocument(user.id, id)

    const { error } = await supabase
      .from('about_me_documents')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    await resyncCorpus(supabase, user.id)
    scheduleContextRefresh(user.id)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[about-me/documents DELETE]', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
