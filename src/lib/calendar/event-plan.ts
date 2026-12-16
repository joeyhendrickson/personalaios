import { WEEKDAY_INDEX } from './weekday'
import type { CalendarTimeWindow, DayKey } from './preferences'

export type CalendarRecurrence = 'none' | 'daily' | 'weekly'

// Keep recurring writes finite so every occurrence can be checked before insertion.
export const MAX_CALENDAR_OCCURRENCES = 8
export const MAX_CALENDAR_DURATION_MINUTES = 24 * 60
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const MIN_INSTANT = Date.parse('0001-01-01T00:00:00Z')
const MAX_INSTANT = Date.parse('9999-12-31T23:59:59.999Z')
const DATE_TIME =
  /^(\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d)(?::([0-5]\d)(?:\.(\d{1,3}))?)?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?$/
const CLOCK = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const OPERATION_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export class CalendarPlanError extends Error {}

export type CalendarInterval = { start: number; end: number }
export type CalendarEventPlan = {
  summary: string
  description: string
  startDateTime: string
  endDateTime: string
  timeZone: string
  recurrence: CalendarRecurrence
  recurrenceCount: number
  operationId?: string
  occurrences: CalendarInterval[]
}

function wallFormatter(timeZone: string) {
  if (!timeZone || /^[+-]/.test(timeZone)) {
    throw new CalendarPlanError('Choose a valid IANA time zone.')
  }
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3,
      hourCycle: 'h23',
    })
  } catch {
    throw new CalendarPlanError('Choose a valid IANA time zone.')
  }
}

// A local date/time represented on the UTC axis for arithmetic on the wall clock.
function wallAt(instant: number, formatter: Intl.DateTimeFormat): number {
  const parts = Object.fromEntries(
    formatter.formatToParts(instant).map((part) => [part.type, part.value])
  )
  const { year, month, day, hour, minute, second, fractionalSecond } = parts
  return Date.parse(
    `${year.padStart(4, '0')}-${month}-${day}T${hour}:${minute}:${second}.${fractionalSecond}Z`
  )
}

/** Reject clock times with no unique instant instead of silently shifting them at DST transitions. */
function resolveWall(wall: number, formatter: Intl.DateTimeFormat): number {
  if (!Number.isFinite(wall) || wall < MIN_INSTANT || wall > MAX_INSTANT) {
    throw new CalendarPlanError('An occurrence falls outside supported calendar dates.')
  }
  const offsets = new Set(
    [-1, 0, 1].map((days) => {
      const sample = wall + days * DAY
      return wallAt(sample, formatter) - sample
    })
  )
  const matches = [...offsets]
    .map((offset) => wall - offset)
    .filter(
      (instant) =>
        instant >= MIN_INSTANT && instant <= MAX_INSTANT && wallAt(instant, formatter) === wall
    )
  if (matches.length !== 1) {
    throw new CalendarPlanError(
      `${new Date(wall).toISOString().slice(0, 16).replace('T', ' ')} is ambiguous or does not exist in ${formatter.resolvedOptions().timeZone}. Choose another time.`
    )
  }
  return matches[0]
}

function parseDateTime(value: unknown, formatter: Intl.DateTimeFormat): number {
  const parts = typeof value === 'string' ? DATE_TIME.exec(value) : null
  if (!parts || parts[0] !== value) {
    throw new CalendarPlanError('Start and end must be valid ISO dates and times.')
  }
  const [, minutes, seconds = '00', milliseconds = '', offset] = parts
  const iso = `${minutes}:${seconds}.${milliseconds.padEnd(3, '0')}`
  const wall = Date.parse(`${iso}Z`)
  // Date.parse can roll an impossible date (such as February 30) into the next month.
  const instant = offset ? Date.parse(`${iso}${offset}`) : wall
  if (
    !Number.isFinite(instant) ||
    wall < MIN_INSTANT ||
    instant < MIN_INSTANT ||
    instant > MAX_INSTANT ||
    new Date(wall).toISOString() !== `${iso}Z`
  ) {
    throw new CalendarPlanError('Start and end must be valid calendar dates.')
  }
  return offset ? instant : resolveWall(wall, formatter)
}

function durationInMinutes(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > MAX_CALENDAR_DURATION_MINUTES
  ) {
    throw new CalendarPlanError(
      `Duration must be a whole number from 1 to ${MAX_CALENDAR_DURATION_MINUTES} minutes.`
    )
  }
  return value
}

export function planCalendarEvent(input: unknown): CalendarEventPlan {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new CalendarPlanError('An event is required.')
  }
  const event = input as Record<string, unknown>
  const summary = typeof event.summary === 'string' ? event.summary.trim() : ''
  if (!summary) throw new CalendarPlanError('An event title is required.')
  const recurrence = event.recurrence === undefined ? 'none' : event.recurrence
  if (recurrence !== 'none' && recurrence !== 'daily' && recurrence !== 'weekly') {
    throw new CalendarPlanError('Recurrence must be one-time, daily or weekly.')
  }
  const count =
    event.recurrenceCount === undefined
      ? recurrence === 'none'
        ? 1
        : MAX_CALENDAR_OCCURRENCES
      : event.recurrenceCount
  if (
    typeof count !== 'number' ||
    !Number.isInteger(count) ||
    (recurrence === 'none' ? count !== 1 : count < 2 || count > MAX_CALENDAR_OCCURRENCES)
  ) {
    throw new CalendarPlanError(
      `One-time events must occur once; recurring events must occur 2 to ${MAX_CALENDAR_OCCURRENCES} times.`
    )
  }
  if (
    event.operationId !== undefined &&
    (typeof event.operationId !== 'string' || !OPERATION_ID.test(event.operationId))
  ) {
    throw new CalendarPlanError('The event operation ID must be a UUID.')
  }

  const zone = event.timeZone === undefined ? 'America/New_York' : event.timeZone
  if (typeof zone !== 'string') throw new CalendarPlanError('Choose a valid IANA time zone.')
  const formatter = wallFormatter(zone)
  const start = parseDateTime(event.startDateTime, formatter)
  const end = parseDateTime(event.endDateTime, formatter)
  const duration = durationInMinutes((end - start) / MINUTE) * MINUTE
  const occurrences = [{ start, end }]

  if (recurrence !== 'none') {
    const localStart = wallAt(start, formatter)
    const localEnd = wallAt(end, formatter)
    const interval = recurrence === 'daily' ? DAY : 7 * DAY
    for (let i = 0; i < count; i++) {
      const occurrenceStart = resolveWall(localStart + interval * i, formatter)
      const occurrenceEnd = resolveWall(localEnd + interval * i, formatter)
      if (localEnd - localStart !== duration || occurrenceEnd - occurrenceStart !== duration) {
        throw new CalendarPlanError(
          'A recurring block crosses a clock change and would not keep the same time and duration. Choose another time.'
        )
      }
      if (i > 0) occurrences.push({ start: occurrenceStart, end: occurrenceEnd })
    }
  }

  return {
    summary,
    description: typeof event.description === 'string' ? event.description.trim() : '',
    startDateTime: new Date(start).toISOString(),
    endDateTime: new Date(end).toISOString(),
    timeZone: formatter.resolvedOptions().timeZone,
    recurrence,
    recurrenceCount: count,
    operationId: (event.operationId as string | undefined)?.toLowerCase(),
    occurrences,
  }
}

type ProposedBlock = {
  id: string
  title: string
  description: string
  weekday: string
  start_time: string
  duration_minutes: number
  recurrence: CalendarRecurrence
  selected?: boolean
  added?: boolean
}

export function selectedCalendarBlocks<T extends ProposedBlock>(blocks: readonly T[]): T[] {
  return blocks.filter((block) => block.selected === true && !block.added)
}

export function previewCalendarBlocks(
  blocks: readonly ProposedBlock[],
  timeZone: string,
  now: Date
): { id: string; plan: CalendarEventPlan }[] {
  const selected = selectedCalendarBlocks(blocks)
  if (!selected.length) return []
  const formatter = wallFormatter(timeZone)
  const localNow = wallAt(now.getTime(), formatter)
  const today = Math.floor(localNow / DAY) * DAY

  return selected.map((block) => {
    try {
      if (!Object.hasOwn(WEEKDAY_INDEX, block.weekday) || !CLOCK.test(block.start_time)) {
        throw new CalendarPlanError('Choose a valid weekday and start time.')
      }
      const target = WEEKDAY_INDEX[block.weekday as DayKey]
      const diff = (target - new Date(today).getUTCDay() + 7) % 7
      const [hour, minute] = block.start_time.split(':').map(Number)
      let localStart = today + diff * DAY + (hour * 60 + minute) * MINUTE
      if (localStart <= localNow) localStart += 7 * DAY
      const start = resolveWall(localStart, formatter)
      const end = start + durationInMinutes(block.duration_minutes) * MINUTE
      return {
        id: block.id,
        plan: planCalendarEvent({
          summary: block.title,
          description: block.description,
          startDateTime: new Date(start).toISOString(),
          endDateTime: new Date(end).toISOString(),
          timeZone,
          recurrence: block.recurrence,
        }),
      }
    } catch (error) {
      if (error instanceof CalendarPlanError) {
        throw new CalendarPlanError(`${block.title || 'Untitled block'}: ${error.message}`)
      }
      throw error
    }
  })
}

export function intervalsOverlap(a: CalendarInterval, b: CalendarInterval): boolean {
  return a.start < b.end && b.start < a.end
}

export function firstOccurrenceFitsWindow(
  plan: CalendarEventPlan,
  window: CalendarTimeWindow
): boolean {
  const { start, end } = plan.occurrences[0]
  const formatter = wallFormatter(plan.timeZone)
  const localStart = wallAt(start, formatter)
  const localEnd = wallAt(end, formatter)
  const day = Math.floor(localStart / DAY) * DAY
  const dayIndex = new Date(day).getUTCDay()
  const windowStart = day + window.start_hour * 60 * MINUTE
  const windowEnd = day + window.end_hour * 60 * MINUTE
  return (
    window.days.some((key) => WEEKDAY_INDEX[key] === dayIndex) &&
    localStart >= windowStart &&
    localStart < windowEnd &&
    localEnd >= windowStart &&
    localEnd <= windowEnd
  )
}
