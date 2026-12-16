import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  LIFE_COACH_FOLLOW_UP_TABLE,
  MAX_FOLLOW_UP_ACTION_LENGTH,
  parseFollowUpAction,
} from '@/lib/life-coach/follow-up-action'

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

async function handleFollowUp(request: Request, operation: 'load' | 'save' | 'drop') {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()
    if (authError || !user) return json({ error: 'Sign in to use your Life Coach follow-up.' }, 401)

    const table = supabase.from(LIFE_COACH_FOLLOW_UP_TABLE)
    if (operation === 'load') {
      const { data, error } = await table.select('action').eq('user_id', user.id).maybeSingle()
      if (error) throw error
      return json({ action: data?.action ?? null })
    }

    if (operation === 'drop') {
      const { error } = await table.delete().eq('user_id', user.id)
      if (error) throw error
      return json({ action: null })
    }

    const body = await request.json().catch(() => null)
    const action = parseFollowUpAction(body?.action)
    if (!action) {
      return json(
        { error: `Enter an action of up to ${MAX_FOLLOW_UP_ACTION_LENGTH} characters.` },
        400
      )
    }

    const { error } = await table.upsert({ user_id: user.id, action }, { onConflict: 'user_id' })
    if (error) throw error
    return json({ action })
  } catch {
    return json({ error: `Couldn't ${operation} your follow-up action. Please try again.` }, 500)
  }
}

export async function GET(request: Request) {
  return handleFollowUp(request, 'load')
}

export async function PUT(request: Request) {
  return handleFollowUp(request, 'save')
}

export async function DELETE(request: Request) {
  return handleFollowUp(request, 'drop')
}
