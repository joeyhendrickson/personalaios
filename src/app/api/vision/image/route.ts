import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { paintAndStoreVisionImage, persistVisionImageFields } from '@/lib/vision/paint-vision-image'
import { loadUserVisionRow } from '@/lib/vision/user-vision-row'

export const runtime = 'nodejs'
export const maxDuration = 180

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const statement = typeof body?.vision_statement === 'string' ? body.vision_statement.trim() : ''
  const persist = body?.persist !== false
  const dreams = Array.isArray(body?.dreams)
    ? body.dreams.filter((d: unknown): d is string => typeof d === 'string' && d.trim().length > 0)
    : []

  if (!statement) {
    return NextResponse.json({ error: 'Vision statement is required.' }, { status: 400 })
  }

  if (persist) {
    const existing = await loadUserVisionRow(supabase, user.id)
    if (
      existing?.vision_image_url &&
      existing.vision_image_source?.trim() === statement &&
      body?.force !== true
    ) {
      return NextResponse.json({
        image_url: existing.vision_image_url,
        reused: true,
      })
    }
  }

  const painted = await paintAndStoreVisionImage({
    userId: user.id,
    statement,
    dreams,
    route: '/api/vision/image',
    persistCanonical: persist,
  })
  if (!painted) {
    return NextResponse.json(
      { error: 'Could not paint this vision. Try again in a moment.' },
      { status: 502 }
    )
  }

  if (persist) {
    await persistVisionImageFields(supabase, user.id, {
      vision_image_url: painted.imageUrl,
      vision_image_source: statement,
      vision_image_prompt: painted.prompt,
    })
  }

  return NextResponse.json({
    image_url: painted.imageUrl,
    reused: false,
  })
}
