import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  isMissingResumeBuilderTable,
  listGenerations,
  listSources,
  loadGeneration,
  RB_MIGRATION_HINT,
  updateGenerationDocument,
} from '@/lib/resume-builder/persist'
import { updateGenerationSchema } from '@/lib/resume-builder/validate'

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
    const generationId = new URL(request.url).searchParams.get('generationId')
    const [sources, generations] = await Promise.all([
      listSources(supabase, user.id),
      listGenerations(supabase, user.id),
    ])

    let generation = null
    if (generationId && UUID_RE.test(generationId)) {
      generation = await loadGeneration(supabase, user.id, generationId, sources)
    }

    return NextResponse.json({
      sources,
      generations,
      generation,
      max_sources: 10,
    })
  } catch (error) {
    console.error('[resume-builder GET]', error)
    const missing = isMissingResumeBuilderTable(error)
    return NextResponse.json(
      { error: missing ? RB_MIGRATION_HINT : 'Failed to load Resume Builder' },
      { status: missing ? 409 : 500 }
    )
  }
}

export async function PATCH(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const parsed = updateGenerationSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid resume edits.' }, { status: 400 })
    }
    const body = parsed.data
    const [existing, sources] = await Promise.all([
      loadGeneration(supabase, user.id, body.generation_id),
      listSources(supabase, user.id),
    ])
    if (!existing) return NextResponse.json({ error: 'Resume not found' }, { status: 404 })

    const generation = await updateGenerationDocument(
      supabase,
      user.id,
      body.generation_id,
      body.resume_document,
      body.updated_at ?? existing.updated_at,
      sources
    )
    if (!generation) {
      return NextResponse.json(
        {
          error:
            'This resume was updated elsewhere. You can download your draft. To continue editing the latest version, discard your unsaved edits and reopen this resume.',
        },
        { status: 409 }
      )
    }
    return NextResponse.json({ generation })
  } catch (error) {
    console.error('[resume-builder PATCH]', error)
    const missing = isMissingResumeBuilderTable(error)
    return NextResponse.json(
      { error: missing ? RB_MIGRATION_HINT : 'Failed to save resume edits' },
      { status: missing ? 409 : 500 }
    )
  }
}
