import type { SupabaseClient } from '@supabase/supabase-js'
import type { EmailAlertPartner, EmailAlertSettings, EmailAlertSettingsInput } from './types'
import { clampHour, isValidEmail, normalizeEmail, normalizePartnerEmails } from './validate'

const SETTINGS_COLUMNS =
  'user_id, enabled, destination_email, morning_enabled, morning_hour, evening_enabled, evening_hour, night_enabled, night_hour, spark_enabled, spark_hour, challenge_enabled, challenge_hour, partners_consented'

export function defaultSettings(userId: string, fallbackEmail: string | null): EmailAlertSettings {
  return {
    user_id: userId,
    enabled: false,
    destination_email: fallbackEmail,
    morning_enabled: true,
    morning_hour: 7,
    evening_enabled: true,
    evening_hour: 20,
    night_enabled: true,
    night_hour: 21,
    spark_enabled: true,
    spark_hour: 11,
    challenge_enabled: true,
    challenge_hour: 15,
    partners_consented: false,
  }
}

export async function loadSettings(
  db: SupabaseClient,
  userId: string,
  fallbackEmail: string | null
): Promise<{ settings: EmailAlertSettings; partners: EmailAlertPartner[] }> {
  const [{ data: row }, { data: partnerRows }] = await Promise.all([
    db.from('email_alert_settings').select(SETTINGS_COLUMNS).eq('user_id', userId).maybeSingle(),
    db
      .from('email_alert_partners')
      .select('id, email, label, unsubscribe_token')
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
  ])

  return {
    settings: row
      ? ({ ...defaultSettings(userId, fallbackEmail), ...row } as EmailAlertSettings)
      : defaultSettings(userId, fallbackEmail),
    partners: (partnerRows ?? []) as EmailAlertPartner[],
  }
}

export async function saveSettings(
  db: SupabaseClient,
  userId: string,
  input: EmailAlertSettingsInput,
  fallbackEmail: string | null
): Promise<{ settings: EmailAlertSettings; partners: EmailAlertPartner[] }> {
  const current = await loadSettings(db, userId, fallbackEmail)
  const destination = normalizeEmail(
    input.destination_email ?? current.settings.destination_email ?? fallbackEmail
  )
  if (destination && !isValidEmail(destination)) {
    throw new Error('Enter a valid destination email.')
  }

  const partnerParsed = Object.prototype.hasOwnProperty.call(input, 'partner_emails')
    ? normalizePartnerEmails(input.partner_emails)
    : { emails: current.partners.map((p) => p.email) }
  if (partnerParsed.error) throw new Error(partnerParsed.error)

  const partnersConsented = Boolean(input.partners_consented ?? current.settings.partners_consented)
  if (partnerParsed.emails.length > 0 && !partnersConsented) {
    throw new Error(
      'Confirm that each friend or accountability partner asked to receive your LifeStacks summaries.'
    )
  }

  const payload = {
    user_id: userId,
    enabled: Boolean(input.enabled ?? current.settings.enabled),
    destination_email: destination || fallbackEmail,
    morning_enabled: input.morning_enabled ?? current.settings.morning_enabled,
    morning_hour: clampHour(input.morning_hour ?? current.settings.morning_hour, 7),
    evening_enabled: input.evening_enabled ?? current.settings.evening_enabled,
    evening_hour: clampHour(input.evening_hour ?? current.settings.evening_hour, 20),
    night_enabled: input.night_enabled ?? current.settings.night_enabled,
    night_hour: clampHour(input.night_hour ?? current.settings.night_hour, 21),
    spark_enabled: input.spark_enabled ?? current.settings.spark_enabled,
    spark_hour: clampHour(input.spark_hour ?? current.settings.spark_hour, 11),
    challenge_enabled: input.challenge_enabled ?? current.settings.challenge_enabled,
    challenge_hour: clampHour(input.challenge_hour ?? current.settings.challenge_hour, 15),
    partners_consented: partnersConsented,
  }

  const { error } = await db.from('email_alert_settings').upsert(payload, { onConflict: 'user_id' })
  if (error) throw new Error(error.message)

  if (Object.prototype.hasOwnProperty.call(input, 'partner_emails')) {
    const keep = new Set(partnerParsed.emails)
    for (const existing of current.partners) {
      if (!keep.has(existing.email)) {
        await db.from('email_alert_partners').delete().eq('id', existing.id).eq('user_id', userId)
      }
    }
    for (const email of partnerParsed.emails) {
      if (current.partners.some((p) => p.email === email)) continue
      const { error: partnerError } = await db.from('email_alert_partners').insert({
        user_id: userId,
        email,
      })
      if (partnerError) throw new Error(partnerError.message)
    }
  }

  return loadSettings(db, userId, fallbackEmail)
}
