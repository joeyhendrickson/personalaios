import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  computeGoalsSignature,
  goalsHaveNewAdditionsSinceSignature,
} from '@/lib/vision/goals-signature'
import {
  paintAndStoreVisionImage,
  persistVisionImageFields,
  resolveStoredVisionImageUrl,
} from '@/lib/vision/paint-vision-image'
import { loadUserVisionRow } from '@/lib/vision/user-vision-row'

export const runtime = 'nodejs'
export const maxDuration = 180

async function loadGoalsSignature(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
) {
  const { data: goals } = await supabase
    .from('goals')
    .select('id, title, status')
    .eq('user_id', userId)
  const activeGoals = (goals || []).filter((g) => (g.status || '').toLowerCase() !== 'completed')
  return {
    signature: computeGoalsSignature(goals || []),
    goals: goals || [],
    hasGoals: (goals || []).length > 0,
    activeGoalCount: activeGoals.length,
  }
}

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const row = await loadUserVisionRow(supabase, user.id)

  const { signature, goals, hasGoals, activeGoalCount } = await loadGoalsSignature(
    supabase,
    user.id
  )

  const visionStatement = row?.vision_statement?.trim() || ''
  let storedSignature = row?.goals_signature ?? null

  // Migrate legacy title-based signatures to goal-id snapshots (no update prompt).
  if (
    storedSignature &&
    storedSignature.includes('|') &&
    visionStatement.length > 0 &&
    signature.length > 0
  ) {
    await supabase.from('user_vision').update({ goals_signature: signature }).eq('user_id', user.id)
    storedSignature = signature
  }

  // Recommend an update only when a new goal was added since the vision was aligned.
  const needsUpdate =
    visionStatement.length > 0 &&
    hasGoals &&
    storedSignature !== null &&
    goalsHaveNewAdditionsSinceSignature(storedSignature, goals)

  const visionImageUrl =
    row?.vision_image_url ||
    (visionStatement ? await resolveStoredVisionImageUrl(user.id) : null) ||
    null

  return NextResponse.json({
    vision_statement: visionStatement,
    vision_image_url: visionImageUrl,
    updated_at: row?.updated_at ?? null,
    has_goals: hasGoals,
    active_goal_count: activeGoalCount,
    needs_update: needsUpdate,
    current_signature: signature,
  })
}

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const visionStatement = typeof body?.vision_statement === 'string' ? body.vision_statement : ''

  if (visionStatement.trim().length === 0) {
    return NextResponse.json({ error: 'Vision statement cannot be empty.' }, { status: 400 })
  }
  if (visionStatement.length > 2000) {
    return NextResponse.json(
      { error: 'Vision statement is too long (max 2000 characters).' },
      { status: 400 }
    )
  }

  // Align the saved vision to the current goals state.
  const { signature } = await loadGoalsSignature(supabase, user.id)

  const existing = await loadUserVisionRow(supabase, user.id)
  const trimmed = visionStatement.trim()
  const { error } = await supabase.from('user_vision').upsert(
    {
      user_id: user.id,
      vision_statement: trimmed,
      goals_signature: signature,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  )

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  let visionImageUrl = existing?.vision_image_url ?? null
  const statementChanged = existing?.vision_image_source?.trim() !== trimmed
  if (!visionImageUrl || statementChanged) {
    const painted = await paintAndStoreVisionImage({
      userId: user.id,
      statement: trimmed,
      route: '/api/vision',
    })
    if (painted) {
      visionImageUrl = painted.imageUrl
      await persistVisionImageFields(supabase, user.id, {
        vision_image_url: painted.imageUrl,
        vision_image_source: trimmed,
        vision_image_prompt: painted.prompt,
      })
    }
  }

  return NextResponse.json({
    success: true,
    vision_statement: trimmed,
    vision_image_url: visionImageUrl,
    needs_update: false,
  })
}
