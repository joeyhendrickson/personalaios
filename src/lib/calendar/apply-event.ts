import { createHash } from 'node:crypto'
import { intervalsOverlap, type CalendarEventPlan, type CalendarInterval } from './event-plan'

export type CreatedCalendarEvent = { id: string | null; htmlLink: string | null }
export type CalendarEventIdentity = { id: string; fingerprint: string }

type CalendarWriter = {
  lookup: (id: string) => Promise<
    | (CreatedCalendarEvent & {
        fingerprint?: string
        status?: string
      })
    | null
  >
  busy: (range: { timeMin: string; timeMax: string }) => Promise<CalendarInterval[]>
  insert: (identity?: CalendarEventIdentity) => Promise<CreatedCalendarEvent>
  isDuplicate: (error: unknown) => boolean
}

export class CalendarApplyError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 409,
    readonly conflict?: { startDateTime: string; endDateTime: string }
  ) {
    super(message)
  }
}

function hash(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

/** Reconcile a lost insert response before doing a busy check or retrying the write. */
export async function applyCalendarEvent(
  plan: CalendarEventPlan,
  userId: string,
  writer: CalendarWriter,
  now: () => number = Date.now
): Promise<{ event: CreatedCalendarEvent; reused: boolean }> {
  const identity = plan.operationId
    ? {
        id: `ls${hash([userId, plan.operationId])}`,
        fingerprint: hash([
          plan.summary,
          plan.description,
          plan.startDateTime,
          plan.endDateTime,
          plan.timeZone,
          plan.recurrence,
          plan.recurrenceCount,
        ]),
      }
    : undefined

  async function recover(identity: CalendarEventIdentity) {
    const event = await writer.lookup(identity.id)
    if (!event) return null
    if (
      event.status === 'cancelled' ||
      event.id !== identity.id ||
      event.fingerprint !== identity.fingerprint
    ) {
      throw new CalendarApplyError(
        'This operation ID was already used for a different or deleted event. Review a new preview.',
        409
      )
    }
    return { event: { id: event.id, htmlLink: event.htmlLink }, reused: true }
  }

  if (identity) {
    const existing = await recover(identity)
    if (existing) return existing
  }

  const first = plan.occurrences[0]
  const last = plan.occurrences[plan.occurrences.length - 1]
  function assertFuture() {
    if (first.start <= now()) {
      throw new CalendarApplyError('This block starts in the past. Review a new preview.', 400)
    }
  }
  assertFuture()
  const busy = await writer.busy({
    timeMin: new Date(first.start).toISOString(),
    timeMax: new Date(last.end).toISOString(),
  })
  const conflict = plan.occurrences.find((occurrence) =>
    busy.some((interval) => intervalsOverlap(occurrence, interval))
  )
  if (conflict) {
    // A concurrent retry may have inserted this exact event after our first lookup.
    if (identity) {
      const existing = await recover(identity)
      if (existing) return existing
    }
    throw new CalendarApplyError(
      'This block overlaps a busy time on your primary Google Calendar.',
      409,
      {
        startDateTime: new Date(conflict.start).toISOString(),
        endDateTime: new Date(conflict.end).toISOString(),
      }
    )
  }

  assertFuture()
  try {
    return { event: await writer.insert(identity), reused: false }
  } catch (error) {
    if (identity && writer.isDuplicate(error)) {
      const existing = await recover(identity)
      if (existing) return existing
    }
    throw error
  }
}
