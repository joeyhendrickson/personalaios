import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { collectLifeSnapshot } from './collect-snapshot'
import { deliverEmailAlert } from './send'
import { loadSettings } from './settings'
import type { EmailAlertKind } from './types'

export async function dispatchEmailAlert(opts: {
  admin: SupabaseClient
  userId: string
  kind: EmailAlertKind
  timezone: string
  accountEmail: string
  displayName: string | null
  preview?: boolean
}) {
  const { settings, partners } = await loadSettings(opts.admin, opts.userId, opts.accountEmail)
  const ownerEmail = settings.destination_email || opts.accountEmail
  if (!ownerEmail) throw new Error('No destination email on this profile.')

  const snapshot = await collectLifeSnapshot(
    opts.admin,
    opts.userId,
    opts.timezone,
    opts.accountEmail,
    opts.displayName
  )

  const delivered = await deliverEmailAlert({
    kind: opts.kind,
    snapshot,
    ownerEmail,
    partners,
    includePartners: settings.partners_consented,
    preview: opts.preview,
  })

  const { error } = await opts.admin.from('email_alert_sends').insert({
    user_id: opts.userId,
    kind: delivered.kind,
    local_date: snapshot.localDate,
    subject: delivered.subject,
    recipients: delivered.recipients,
    hero_image_url: delivered.heroImageUrl,
    resend_id: delivered.resendIds[0] || null,
    preview: Boolean(opts.preview),
    payload: {
      pointsToday: snapshot.pointsToday,
      pointsThisWeek: snapshot.pointsThisWeek,
      pointsLastWeek: snapshot.pointsLastWeek,
      energy: snapshot.energy,
      stress: snapshot.stress,
    },
  })
  if (error && !opts.preview) {
    // Unique day/kind collision means this cron already sent.
    if (!/duplicate|unique/i.test(error.message)) throw new Error(error.message)
  }

  return { delivered, snapshot }
}
