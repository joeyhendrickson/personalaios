import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { generateTailoredResume } from '@/lib/resume-builder/generate'
import {
  insertGeneration,
  isMissingResumeBuilderTable,
  listSources,
  RB_MIGRATION_HINT,
} from '@/lib/resume-builder/persist'
import { generateResumeSchema } from '@/lib/resume-builder/validate'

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
    const body = generateResumeSchema.parse(await request.json())
    const allSources = await listSources(supabase, user.id)
    if (allSources.length === 0) {
      return NextResponse.json(
        { error: 'Add at least one resume copy before generating.' },
        { status: 400 }
      )
    }

    const selected =
      body.source_ids && body.source_ids.length > 0
        ? allSources.filter((source) => body.source_ids!.includes(source.id))
        : allSources

    if (selected.length === 0) {
      return NextResponse.json(
        { error: 'Selected resume sources were not found.' },
        { status: 400 }
      )
    }

    const generated = await generateTailoredResume({
      target_role: body.target_role,
      company_name: body.company_name ?? '',
      job_description: body.job_description,
      sources: selected,
    })

    const generation = await insertGeneration(supabase, user.id, {
      target_role: body.target_role,
      company_name: body.company_name ?? '',
      job_description: body.job_description,
      resume_document: generated.resume_document,
      strategy: generated.strategy,
      source_ids: selected.map((source) => source.id),
    })

    return NextResponse.json({
      generation,
      used_fallback: generated.used_fallback,
    })
  } catch (error) {
    console.error('[resume-builder/generate POST]', error)
    const missing = isMissingResumeBuilderTable(error)
    const message = error instanceof Error ? error.message : 'Failed to generate resume'
    return NextResponse.json(
      { error: missing ? RB_MIGRATION_HINT : message },
      { status: missing ? 409 : 500 }
    )
  }
}
