/** Scopes requested when connecting Google Calendar. */
export const GOOGLE_CALENDAR_SCOPES: string[] = [
  'openid',
  'https://www.googleapis.com/auth/userinfo.email',
  // Required to list / see existing events. calendar.events alone can insert
  // events while still failing events.list with "insufficient authentication scopes".
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.events',
]

const READ_SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/calendar.events.readonly',
]

export const CALENDAR_READ_SCOPE_ERROR =
  'LifeStacks can add events, but Google has not granted permission to read your calendar. Reconnect Google Calendar to see this week.'

export function parseGoogleScopeList(scope: string | null | undefined): string[] {
  if (!scope?.trim()) return []
  return scope.split(/[\s,]+/).filter(Boolean)
}

export function googleCalendarScopeAllowsRead(scope: string | null | undefined): boolean {
  const granted = parseGoogleScopeList(scope)
  if (granted.length === 0) return false
  return READ_SCOPES.some((needed) => granted.includes(needed))
}

export function isInsufficientCalendarScopeError(message: string | null | undefined): boolean {
  return /insufficient authentication scopes/i.test(message || '')
}
