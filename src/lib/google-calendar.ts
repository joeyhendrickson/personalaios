import { google } from 'googleapis'
import { googleApiErrorMessage } from './calendar/google-api-error'
import {
  parseGoogleCalendarEvent,
  type GoogleCalendarEvent,
  type RawGoogleCalendarEvent,
} from './calendar/google-events'
import { GOOGLE_CALENDAR_SCOPES } from './calendar/google-scopes'
import type { CalendarInterval, CalendarRecurrence } from './calendar/event-plan'
import type { CalendarEventIdentity, CreatedCalendarEvent } from './calendar/apply-event'

export { GOOGLE_CALENDAR_SCOPES }
export type { CalendarRecurrence }

/**
 * Google Calendar integration for Lifestacks Calendar.
 * Auth: Google OAuth 2.0. API: Google Calendar v3.
 * Reuses the shared GOOGLE_* OAuth client when dedicated calendar creds are absent.
 */

function getClientId(): string | undefined {
  return process.env.GOOGLE_CALENDAR_CLIENT_ID || process.env.GOOGLE_CLIENT_ID
}

function getClientSecret(): string | undefined {
  return process.env.GOOGLE_CALENDAR_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET
}

export function isGoogleCalendarConfigured(): boolean {
  return Boolean(getClientId() && getClientSecret())
}

function normalizeSiteUrl(url: string): string {
  return url.trim().replace(/\/$/, '')
}

export function getGoogleCalendarRedirectUri(requestOrigin?: string): string {
  const explicit = process.env.GOOGLE_CALENDAR_REDIRECT_URI
  if (explicit?.trim()) {
    return normalizeSiteUrl(explicit)
  }
  // Prefer canonical site URL over request host (avoids www vs apex mismatches).
  const siteUrl = normalizeSiteUrl(
    process.env.NEXT_PUBLIC_SITE_URL || requestOrigin || 'http://localhost:3000'
  )
  return `${siteUrl}/api/calendar/callback`
}

export function getGoogleCalendarOAuthDebug(requestOrigin?: string) {
  const clientId = getClientId()
  return {
    redirect_uri: getGoogleCalendarRedirectUri(requestOrigin),
    client_id_suffix: clientId ? clientId.slice(-20) : null,
    uses_explicit_redirect_env: Boolean(process.env.GOOGLE_CALENDAR_REDIRECT_URI?.trim()),
  }
}

export function createGoogleCalendarOAuthClient(requestOrigin?: string) {
  return new google.auth.OAuth2(
    getClientId(),
    getClientSecret(),
    getGoogleCalendarRedirectUri(requestOrigin)
  )
}

export function getGoogleCalendarAuthUrl(state: string, requestOrigin?: string): string {
  return createGoogleCalendarOAuthClient(requestOrigin).generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: false,
    scope: GOOGLE_CALENDAR_SCOPES,
    state,
  })
}

export interface GoogleCalendarTokens {
  access_token: string
  refresh_token: string | null
  expiry_date: number | null
  scope: string | null
}

export async function exchangeGoogleCalendarCode(
  code: string,
  requestOrigin?: string
): Promise<GoogleCalendarTokens> {
  const client = createGoogleCalendarOAuthClient(requestOrigin)
  const { tokens } = await client.getToken(code)
  return {
    access_token: tokens.access_token || '',
    refresh_token: tokens.refresh_token || null,
    expiry_date: tokens.expiry_date ?? null,
    scope: tokens.scope ?? null,
  }
}

export async function refreshGoogleCalendarToken(
  refreshToken: string
): Promise<GoogleCalendarTokens> {
  const client = createGoogleCalendarOAuthClient()
  client.setCredentials({ refresh_token: refreshToken })
  const { credentials } = await client.refreshAccessToken()
  return {
    access_token: credentials.access_token || '',
    refresh_token: credentials.refresh_token || refreshToken,
    expiry_date: credentials.expiry_date ?? null,
    scope: credentials.scope ?? null,
  }
}

export async function getCalendarConnectedEmail(accessToken: string): Promise<string | null> {
  try {
    const client = createGoogleCalendarOAuthClient()
    client.setCredentials({ access_token: accessToken })
    const oauth2 = google.oauth2({ version: 'v2', auth: client })
    const { data } = await oauth2.userinfo.get()
    return data.email ?? null
  } catch {
    return null
  }
}

export interface CreateCalendarEventInput {
  summary: string
  description?: string
  // RFC3339 timestamps or local wall-clock ISO strings interpreted in `timeZone`.
  startDateTime: string
  endDateTime: string
  timeZone: string
  recurrence?: CalendarRecurrence
  recurrenceCount?: number
}

function recurrenceRule(input: CreateCalendarEventInput): string[] | undefined {
  if (!input.recurrence || input.recurrence === 'none') return undefined
  const count = input.recurrenceCount === undefined ? '' : `;COUNT=${input.recurrenceCount}`
  return [`RRULE:FREQ=${input.recurrence.toUpperCase()}${count}`]
}

export class GoogleCalendarRequestError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'GoogleCalendarRequestError'
    this.status = status
  }
}

export async function createCalendarEvent(
  accessToken: string,
  input: CreateCalendarEventInput,
  identity?: CalendarEventIdentity
): Promise<CreatedCalendarEvent> {
  const requestBody: Record<string, unknown> = {
    summary: input.summary,
    start: { dateTime: input.startDateTime, timeZone: input.timeZone },
    end: { dateTime: input.endDateTime, timeZone: input.timeZone },
  }
  if (input.description?.trim()) requestBody.description = input.description.trim()
  const recurrence = recurrenceRule(input)
  if (recurrence) requestBody.recurrence = recurrence
  if (identity) {
    requestBody.id = identity.id
    requestBody.extendedProperties = { private: { lifestacksFingerprint: identity.fingerprint } }
  }

  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  })

  const payload = (await res.json().catch(() => ({}))) as {
    id?: string
    htmlLink?: string
    error?: { message?: string; errors?: Array<{ message?: string }> }
  }

  if (!res.ok) {
    throw new GoogleCalendarRequestError(
      googleApiErrorMessage({ response: { data: payload } }) ||
        `Google Calendar error ${res.status}`,
      res.status
    )
  }

  if (identity && payload.id !== identity.id) {
    // The write may have succeeded. The caller must retry using the same operation ID.
    throw new GoogleCalendarRequestError('Google Calendar did not confirm the event ID.', 502)
  }
  return { id: payload.id ?? null, htmlLink: payload.htmlLink ?? null }
}

export async function lookupCalendarEvent(accessToken: string, id: string) {
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(id)}`,
    { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
  )
  if (res.status === 404) return null
  const payload = (await res.json().catch(() => ({}))) as {
    id?: string
    htmlLink?: string
    status?: string
    extendedProperties?: { private?: Record<string, string> }
  }
  if (!res.ok) {
    throw new GoogleCalendarRequestError(
      googleApiErrorMessage({ response: { data: payload } }) ||
        `Google Calendar error ${res.status}`,
      res.status
    )
  }
  if (!payload?.id) {
    throw new GoogleCalendarRequestError(
      'Google Calendar returned an incomplete lookup result.',
      502
    )
  }
  return {
    id: payload.id,
    htmlLink: payload.htmlLink ?? null,
    status: payload.status,
    fingerprint: payload.extendedProperties?.private?.lifestacksFingerprint,
  }
}

/** FreeBusy uses Google's own transparency, all-day time zones and recurring instances. */
export async function listPrimaryCalendarBusy(
  accessToken: string,
  range: { timeMin: string; timeMax: string }
): Promise<CalendarInterval[]> {
  const res = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...range, items: [{ id: 'primary' }] }),
    cache: 'no-store',
  })
  const payload = (await res.json().catch(() => ({}))) as {
    calendars?: Record<
      string,
      { errors?: { reason?: string }[]; busy?: { start?: string; end?: string }[] }
    >
  }
  if (!res.ok) {
    throw new GoogleCalendarRequestError(
      googleApiErrorMessage({ response: { data: payload } }) ||
        `Google Calendar error ${res.status}`,
      res.status
    )
  }

  // The sole primary alias can be returned as the underlying calendar ID.
  const calendars = Object.values(payload?.calendars ?? {})
  const calendar = calendars.length === 1 ? calendars[0] : null
  if (calendar?.errors?.some(({ reason }) => reason === 'forbidden')) {
    throw new GoogleCalendarRequestError('Google Calendar did not grant availability access.', 403)
  }
  if (calendar?.errors?.length || !Array.isArray(calendar?.busy)) {
    throw new GoogleCalendarRequestError(
      'Google Calendar did not return primary availability.',
      502
    )
  }
  return calendar.busy.map((interval) => {
    const start = Date.parse(interval?.start ?? '')
    const end = Date.parse(interval?.end ?? '')
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      throw new GoogleCalendarRequestError(
        'Google Calendar returned an invalid busy interval.',
        502
      )
    }
    return { start, end }
  })
}

export async function listCalendarEvents(
  accessToken: string,
  range: { timeMin: string; timeMax: string }
): Promise<GoogleCalendarEvent[]> {
  const collected: GoogleCalendarEvent[] = []
  let pageToken: string | undefined

  do {
    const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events')
    url.searchParams.set('timeMin', range.timeMin)
    url.searchParams.set('timeMax', range.timeMax)
    url.searchParams.set('singleEvents', 'true')
    url.searchParams.set('orderBy', 'startTime')
    url.searchParams.set('maxResults', '250')
    if (pageToken) url.searchParams.set('pageToken', pageToken)

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const payload = (await res.json().catch(() => ({}))) as {
      items?: RawGoogleCalendarEvent[]
      nextPageToken?: string
      error?: { message?: string; errors?: Array<{ message?: string }> }
    }

    if (!res.ok) {
      throw new GoogleCalendarRequestError(
        googleApiErrorMessage({ response: { data: payload } }) ||
          `Google Calendar error ${res.status}`,
        res.status
      )
    }

    for (const item of payload.items ?? []) {
      const parsed = parseGoogleCalendarEvent(item)
      if (parsed) collected.push(parsed)
    }

    pageToken = payload.nextPageToken
  } while (pageToken && collected.length < 500)

  return collected
}
