import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabaseAdmin'
import { dispatchEmailAlert } from '@/lib/email-alerts/dispatch'
import { isEmailAlertKind } from '@/lib/email-alerts/types'

export const maxDuration = 120

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = (await request.json().catch(() => ({}))) as { kind?: string }
  const kind = isEmailAlertKind(body.kind) ? body.kind : 'morning'

  const { data: recent } = await supabase
    .from('email_alert_sends')
    .select('created_at')
    .eq('user_id', user.id)
    .eq('preview', true)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (recent?.created_at && Date.now() - new Date(recent.created_at).getTime() < 90_000) {
    return NextResponse.json(
      { error: 'Wait a minute before sending another preview.' },
      { status: 429 }
    )
  }

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('timezone')
    .eq('user_id', user.id)
    .maybeSingle()
  const { data: account } = await supabase
    .from('profiles')
    .select('name, email')
    .eq('id', user.id)
    .maybeSingle()

  try {
    const admin = createAdminClient()
    const result = await dispatchEmailAlert({
      admin,
      userId: user.id,
      kind,
      timezone: profile?.timezone || 'America/New_York',
      accountEmail: user.email || account?.email || '',
      displayName: account?.name || null,
      preview: true,
    })
    return NextResponse.json({
      ok: true,
      kind,
      subject: result.delivered.subject,
      recipients: result.delivered.recipients,
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Could not send preview' },
      { status: 500 }
    )
  }
}
