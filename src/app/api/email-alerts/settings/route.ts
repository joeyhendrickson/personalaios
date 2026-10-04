import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { loadSettings, saveSettings } from '@/lib/email-alerts/settings'

async function currentUser() {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error || !user) return { supabase, user: null }
  return { supabase, user }
}

export async function GET() {
  const { supabase, user } = await currentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const data = await loadSettings(supabase, user.id, user.email ?? null)
    return NextResponse.json({
      ...data,
      profile_email: user.email ?? null,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load Email Alerts'
    const missing = /does not exist|schema cache|42P01/i.test(message)
    return NextResponse.json(
      {
        error: missing
          ? 'Email Alerts tables are not installed yet. Run migration 102_email_alerts.sql in Supabase.'
          : message,
      },
      { status: missing ? 503 : 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await currentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const body = (await request.json()) as Record<string, unknown>
    const data = await saveSettings(supabase, user.id, body, user.email ?? null)
    await supabase.from('installed_modules').upsert(
      {
        user_id: user.id,
        module_id: 'email-alerts',
        is_active: true,
        last_accessed: new Date().toISOString(),
      },
      { onConflict: 'user_id,module_id' }
    )
    return NextResponse.json(data)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to save Email Alerts'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
