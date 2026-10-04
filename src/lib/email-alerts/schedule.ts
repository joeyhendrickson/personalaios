import type { EmailAlertKind, EmailAlertSettings } from './types'

export function pickDueKinds(opts: {
  settings: EmailAlertSettings
  hour: number
  weekdayIndex: number
  alreadySent: Iterable<EmailAlertKind>
  hasNeglected: boolean
  weekBehind: boolean
}): EmailAlertKind[] {
  const { settings, hour } = opts
  if (!settings.enabled) return []

  const sent = new Set(opts.alreadySent)
  const due: EmailAlertKind[] = []

  const maybe = (kind: EmailAlertKind, enabled: boolean, scheduledHour: number, extra = true) => {
    if (enabled && extra && hour === scheduledHour && !sent.has(kind)) due.push(kind)
  }

  maybe('morning', settings.morning_enabled, settings.morning_hour)
  maybe('evening', settings.evening_enabled, settings.evening_hour)
  maybe('night', settings.night_enabled, settings.night_hour)
  maybe(
    'spark',
    settings.spark_enabled,
    settings.spark_hour,
    opts.weekdayIndex === 3 || (opts.weekdayIndex === 4 && opts.weekBehind)
  )
  maybe(
    'challenge',
    settings.challenge_enabled,
    settings.challenge_hour,
    opts.hasNeglected && opts.weekdayIndex >= 1 && opts.weekdayIndex <= 5
  )

  return due.slice(0, 2)
}
