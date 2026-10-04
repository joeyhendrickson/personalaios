import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabaseAdmin'
import { dispatchEmailAlert } from '@/lib/email-alerts/dispatch'
import { pickDueKinds } from '@/lib/email-alerts/schedule'
import { loadSettings } from '@/lib/email-alerts/settings'
import { weekdayIndexForTimezone } from '@/lib/email-alerts/local-time'
import { localHourMinute, localDateString } from '@/lib/fitness/snapshot-daily-energy'
import type { EmailAlertKind } from '@/lib/email-alerts/types'

export const runtime = 'nodejs'
export const maxDuration = 300
export const dynamic = 'force-dynamic'

function verifyCronRequest(request: NextRequest): boolean {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  const isVercelCron = request.headers.get('user-agent')?.includes('vercel-cron')
  if (isVercelCron) return true
  if (!cronSecret) return process.env.NODE_ENV === 'development'
  return authHeader === `Bearer ${cronSecret}`
}

export async function GET(request: NextRequest) {
  if (!verifyCronRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const forceUser = request.nextUrl.searchParams.get('userId')
  const forceKind = request.nextUrl.searchParams.get('kind') as EmailAlertKind | null

  try {
    const admin = createAdminClient()
    const now = new Date()

    const { data: enabledRows, error } = await admin
      .from('email_alert_settings')
      .select('user_id')
      .eq('enabled', true)

    if (error) {
      return NextResponse.json(
        {
          error: /does not exist|42P01/i.test(error.message)
            ? 'Run migration 102_email_alerts.sql before enabling the cron.'
            : error.message,
        },
        { status: 503 }
      )
    }

    const userIds = [...new Set((enabledRows ?? []).map((row) => row.user_id as string))].filter(
      (id) => !forceUser || id === forceUser
    )

    let sent = 0
    let skipped = 0
    const errors: string[] = []

    for (const userId of userIds) {
      const { data: tzRow } = await admin
        .from('user_profiles')
        .select('timezone')
        .eq('user_id', userId)
        .maybeSingle()
      const timezone = tzRow?.timezone || 'America/New_York'
      const { hour } = localHourMinute(timezone, now)
      const localDate = localDateString(timezone, now)
      const weekdayIndex = weekdayIndexForTimezone(timezone, now)

      const { settings } = await loadSettings(admin, userId, null)
      const { data: already } = await admin
        .from('email_alert_sends')
        .select('kind')
        .eq('user_id', userId)
        .eq('local_date', localDate)
        .eq('preview', false)

      const alreadySent = (already ?? []).map((row) => row.kind as EmailAlertKind)
      const due = forceKind
        ? [forceKind]
        : pickDueKinds({
            settings,
            hour,
            weekdayIndex,
            alreadySent,
            hasNeglected: true,
            weekBehind: true,
          })

      if (due.length === 0) {
        skipped++
        continue
      }

      const { data: userData } = await admin.auth.admin.getUserById(userId)
      const { data: profile } = await admin
        .from('profiles')
        .select('name, email')
        .eq('id', userId)
        .maybeSingle()
      const accountEmail = userData.user?.email || profile?.email || settings.destination_email
      if (!accountEmail) {
        errors.push(`${userId}: missing email`)
        continue
      }

      for (const kind of due) {
        try {
          await dispatchEmailAlert({
            admin,
            userId,
            kind,
            timezone,
            accountEmail,
            displayName: profile?.name || userData.user?.user_metadata?.full_name || null,
          })
          sent++
        } catch (err) {
          errors.push(`${userId}/${kind}: ${err instanceof Error ? err.message : 'send failed'}`)
        }
      }
    }

    return NextResponse.json({
      success: true,
      timestamp: now.toISOString(),
      usersChecked: userIds.length,
      sent,
      skipped,
      errors: errors.slice(0, 20),
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Cron failed' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  return GET(request)
}
