import { NextResponse } from 'next/server'
import { hashSessionInput } from '@/lib/ai/session-cache'
import { createClient } from '@/lib/supabase/server'
import { generateTailoredResume } from '@/lib/resume-builder/generate'
import {
  findCachedGeneration,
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
    const parsed = generateResumeSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Check the role, job description, and selected resumes.' },
        { status: 400 }
      )
    }
    const body = parsed.data
    const allSources = await listSources(supabase, user.id)
    if (allSources.length === 0) {
      return NextResponse.json(
        { error: 'Add at least one resume copy before generating.' },
        { status: 400 }
      )
    }

    const requestedIds = new Set(body.source_ids)
    const selected = requestedIds.size
      ? allSources.filter((source) => requestedIds.has(source.id))
      : allSources

    if (requestedIds.size && selected.length !== requestedIds.size) {
      return NextResponse.json(
        { error: 'One or more selected resume sources were not found.' },
        { status: 400 }
      )
    }

    const inputHash = hashSessionInput([
      body.target_role,
      body.company_name,
      body.job_description,
      ...selected.flatMap((source) => [
        source.id,
        source.updated_at,
        source.title,
        source.file_name,
        source.content_text,
      ]),
    ])
    if (!body.forceRefresh) {
      const cached = await findCachedGeneration(supabase, user.id, inputHash, selected)
      if (cached) return NextResponse.json({ generation: cached, fromCache: true })
    }

    const generated = await generateTailoredResume({
      userId: user.id,
      target_role: body.target_role,
      company_name: body.company_name ?? '',
      job_description: body.job_description,
      sources: selected,
    })

    if (!generated) {
      return NextResponse.json(
        {
          error:
            'Resume generation is unavailable. Try again; your saved resumes have not changed.',
        },
        { status: 503 }
      )
    }

    const generation = await insertGeneration(supabase, user.id, {
      target_role: body.target_role,
      company_name: body.company_name ?? '',
      job_description: body.job_description,
      resume_document: generated.resume_document,
      strategy: generated.strategy,
      sources: selected,
      evidenceAnchors: generated.evidenceAnchors,
      inputHash,
    })

    return NextResponse.json({
      generation,
      fromCache: false,
    })
  } catch (error) {
    console.error('[resume-builder/generate POST]', error)
    const missing = isMissingResumeBuilderTable(error)
    return NextResponse.json(
      { error: missing ? RB_MIGRATION_HINT : 'Failed to generate resume' },
      { status: missing ? 409 : 500 }
    )
  }
}
