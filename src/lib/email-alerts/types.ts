export const EMAIL_ALERT_KINDS = ['morning', 'evening', 'night', 'spark', 'challenge'] as const

export type EmailAlertKind = (typeof EMAIL_ALERT_KINDS)[number]

export const SUMMARY_EMAIL_KINDS: EmailAlertKind[] = ['morning', 'evening']

export const EMAIL_ALERT_KIND_META: Record<
  EmailAlertKind,
  { title: string; blurb: string; defaultHour: number }
> = {
  morning: {
    title: 'Morning start',
    blurb: 'What to complete today — tasks, habits, calendar, and energy.',
    defaultHour: 7,
  },
  evening: {
    title: 'Evening wrap',
    blurb: 'What you finished, points earned, and a short plan for tomorrow.',
    defaultHour: 20,
  },
  night: {
    title: 'Night wind-down',
    blurb: 'Before-bed habits, gratitude, and a calmer night — including nightmare-avoidance cues.',
    defaultHour: 21,
  },
  spark: {
    title: 'Week spark',
    blurb: 'A generated image plus this week vs last week, using your real goals and tasks.',
    defaultHour: 11,
  },
  challenge: {
    title: 'Unfinished fire',
    blurb: 'A mid-day push on prioritized work that is stalling.',
    defaultHour: 15,
  },
}

export type EmailAlertPartner = {
  id: string
  email: string
  label: string | null
  unsubscribe_token: string
}

export type EmailAlertSettings = {
  user_id: string
  enabled: boolean
  destination_email: string | null
  morning_enabled: boolean
  morning_hour: number
  evening_enabled: boolean
  evening_hour: number
  night_enabled: boolean
  night_hour: number
  spark_enabled: boolean
  spark_hour: number
  challenge_enabled: boolean
  challenge_hour: number
  partners_consented: boolean
}

export type EmailAlertSettingsInput = Partial<
  Omit<EmailAlertSettings, 'user_id'> & { partner_emails?: string[] }
>

export type LifeNamedItem = {
  title: string
  note?: string | null
  href?: string
}

export type LifeSnapshot = {
  userId: string
  firstName: string
  displayName: string
  accountEmail: string
  timezone: string
  localDate: string
  weekday: string
  weekdayIndex: number
  vision: string | null
  goals: LifeNamedItem[]
  projects: LifeNamedItem[]
  openTasks: LifeNamedItem[]
  completedToday: LifeNamedItem[]
  habitsOpen: LifeNamedItem[]
  habitsDoneToday: LifeNamedItem[]
  greatDayPatterns: string[]
  neglected: LifeNamedItem[]
  pointsToday: number
  pointsThisWeek: number
  pointsLastWeek: number
  weekDelta: number
  calendarToday: LifeNamedItem[]
  energy: number | null
  stress: number | null
  sleepHours: number | null
  gratitudeDoneToday: boolean
  installedModules: string[]
}

export type ComposedEmail = {
  kind: EmailAlertKind
  subject: string
  preheader: string
  headline: string
  intro: string
  items: Array<{ title: string; note: string; href: string }>
  motivation: string
  ctaLabel: string
  ctaPath: string
  heroImageUrl?: string | null
}

export function isEmailAlertKind(value: string | null | undefined): value is EmailAlertKind {
  return EMAIL_ALERT_KINDS.includes(value as EmailAlertKind)
}

export function isSummaryEmailKind(kind: EmailAlertKind): boolean {
  return SUMMARY_EMAIL_KINDS.includes(kind)
}
