import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { refreshUserContextCache } from '@/lib/ai-context/cache-generator'
import { MIN_ABOUT_ME_WORDS } from '@/lib/about-me/constants'
import { AboutMePersonalityAnalyzer } from '@/lib/about-me/personality-analyzer'
import { syncAboutMeProfileToPinecone } from '@/lib/about-me/sync'
import type { AboutMePersonalityProfile } from '@/lib/about-me/types'
import {
  collectAndScoreUnderstanding,
  persistUnderstandingScore,
} from '@/lib/about-me/understanding-signals'
import { resolveUserOpenAIKey } from '@/lib/write-in-my-voice/openai-key'

async function requireUser() {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error || !user) return { supabase, user: null as null }
  return { supabase, user }
}

function serializeProfile(row: Record<string, unknown> | null) {
  if (!row) return null
  return {
    personality_summary: row.personality_summary,
    traits: row.traits ?? [],
    attributes: row.attributes ?? [],
    personality_confidence: row.personality_confidence ?? null,
    zodiac_sign: row.zodiac_sign ?? null,
    zodiac_display: row.zodiac_display ?? null,
    zodiac_source: row.zodiac_source ?? 'none',
    zodiac_notes: row.zodiac_notes ?? '',
    birthdate_iso: row.birthdate_iso ?? null,
    evidence: row.evidence ?? {},
    document_count: row.document_count ?? 0,
    total_words: row.total_words ?? 0,
    confirmed_interaction_count: row.confirmed_interaction_count ?? 0,
    myers_briggs: row.myers_briggs ?? null,
    myers_briggs_rationale: row.myers_briggs_rationale ?? null,
    recommendations: row.recommendations ?? null,
    last_generated_at: row.last_generated_at,
    updated_at: row.updated_at,
  }
}

export async function GET() {
  try {
    const { supabase, user } = await requireUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: profile, error } = await supabase
      .from('about_me_profiles')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    let understanding = null
    try {
      understanding = await collectAndScoreUnderstanding(user.id)
    } catch (err) {
      console.error('[about-me/profile GET] understanding score failed', err)
    }
    return NextResponse.json({ profile: serializeProfile(profile), understanding })
  } catch (error) {
    console.error('[about-me/profile GET]', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST() {
  try {
    const { supabase, user } = await requireUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: documents, error: documentsError } = await supabase
      .from('about_me_documents')
      .select('id, source_type, content_text, file_name, title, word_count')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    if (documentsError) {
      return NextResponse.json({ error: documentsError.message }, { status: 500 })
    }

    if (!documents?.length) {
      return NextResponse.json(
        {
          error: 'Upload at least one About Me file first. Saved files stay here when you return.',
        },
        { status: 400 }
      )
    }

    const totalWords = documents.reduce((sum, d) => sum + (d.word_count ?? 0), 0)
    if (totalWords < MIN_ABOUT_ME_WORDS) {
      return NextResponse.json(
        { error: `Need at least ${MIN_ABOUT_ME_WORDS} words across saved files.` },
        { status: 400 }
      )
    }

    const openaiKey = await resolveUserOpenAIKey(user.id)
    if (!openaiKey) {
      return NextResponse.json({ error: 'OpenAI API key not configured' }, { status: 400 })
    }

    const analyzer = new AboutMePersonalityAnalyzer(openaiKey, {
      userId: user.id,
      route: '/api/about-me/profile',
    })
    const result: AboutMePersonalityProfile = await analyzer.analyze(documents)

    const { data: saved, error: saveError } = await supabase
      .from('about_me_profiles')
      .upsert(
        {
          user_id: user.id,
          personality_summary: result.personality_summary,
          traits: result.traits,
          attributes: result.attributes,
          personality_confidence: result.personality_confidence,
          zodiac_sign: result.zodiac_sign,
          zodiac_display: result.zodiac_display,
          zodiac_source: result.zodiac_source,
          zodiac_notes: result.zodiac_notes,
          birthdate_iso: result.birthdate_iso,
          evidence: result.evidence,
          document_count: documents.length,
          total_words: totalWords,
          last_generated_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select('*')
      .single()

    if (saveError || !saved) {
      return NextResponse.json(
        { error: saveError?.message ?? 'Could not save profile' },
        { status: 500 }
      )
    }

    await syncAboutMeProfileToPinecone({ userId: user.id, profile: result })
    const understanding = await collectAndScoreUnderstanding(user.id)
    await persistUnderstandingScore(user.id, understanding)
    void refreshUserContextCache(user.id).catch((err) =>
      console.error('[about-me/profile] context cache refresh failed', err)
    )

    return NextResponse.json({ profile: serializeProfile(saved), understanding })
  } catch (error) {
    console.error('[about-me/profile POST]', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Personality summary failed' },
      { status: 500 }
    )
  }
}
