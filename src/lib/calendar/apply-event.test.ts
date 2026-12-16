import { describe, expect, it, vi } from 'vitest'
import { applyCalendarEvent, type CalendarEventIdentity } from './apply-event'
import { planCalendarEvent, type CalendarInterval } from './event-plan'

const plan = planCalendarEvent({
  summary: 'Focus',
  startDateTime: '2027-03-07T09:00:00',
  endDateTime: '2027-03-07T09:30:00',
  timeZone: 'America/New_York',
  recurrence: 'weekly',
  operationId: '4c4d8bae-ff33-44be-9698-69f457c87576',
})
const now = () => Date.parse('2027-03-06T09:00:00Z')

function fakeCalendar() {
  const active = new Map<string, { id: string; fingerprint: string; htmlLink: null }>()
  return {
    active,
    lookup: vi.fn(async (id: string) => active.get(id) ?? null),
    busy: vi.fn(async (): Promise<CalendarInterval[]> => []),
    insert: vi.fn(async (identity?: CalendarEventIdentity) => {
      if (identity) active.set(identity.id, { ...identity, htmlLink: null })
      return { id: identity?.id ?? 'new-event', htmlLink: null }
    }),
    isDuplicate: (error: unknown) => error === duplicate,
  }
}
const duplicate = new Error('Already exists')

describe('Applying Calendar events', () => {
  it('checks one range covering every occurrence and rejects a conflict in the final repeat', async () => {
    const calendar = fakeCalendar()
    const last = plan.occurrences.at(-1)!
    calendar.busy.mockResolvedValue([{ start: last.start + 1, end: last.end }])
    await expect(applyCalendarEvent(plan, 'user', calendar, now)).rejects.toMatchObject({
      status: 409,
      conflict: { startDateTime: new Date(last.start).toISOString() },
    })
    expect(calendar.busy).toHaveBeenCalledWith({
      timeMin: plan.startDateTime,
      timeMax: new Date(last.end).toISOString(),
    })
    expect(calendar.insert).not.toHaveBeenCalled()
  })

  it('does not insert if availability cannot be checked', async () => {
    const calendar = fakeCalendar()
    calendar.busy.mockRejectedValue(new Error('Unavailable'))
    await expect(applyCalendarEvent(plan, 'user', calendar, now)).rejects.toThrow('Unavailable')
    expect(calendar.insert).not.toHaveBeenCalled()
  })

  it('allows back-to-back events and a legacy request without an operation ID', async () => {
    const calendar = fakeCalendar()
    const { start, end } = plan.occurrences[0]
    calendar.busy.mockResolvedValue([
      { start: start - 60_000, end: start },
      { start: end, end: end + 60_000 },
    ])
    await expect(
      applyCalendarEvent({ ...plan, operationId: undefined }, 'user', calendar, now)
    ).resolves.toMatchObject({ event: { id: 'new-event' }, reused: false })
    expect(calendar.insert).toHaveBeenCalledExactlyOnceWith(undefined)
  })

  it('rejects a past block without checking availability or creating it', async () => {
    const calendar = fakeCalendar()
    await expect(
      applyCalendarEvent(plan, 'user', calendar, () => plan.occurrences[0].start)
    ).rejects.toMatchObject({ status: 400 })
    expect(calendar.busy).not.toHaveBeenCalled()
    expect(calendar.insert).not.toHaveBeenCalled()
  })

  it('recovers a lost write response without re-inserting or treating itself as busy', async () => {
    const calendar = fakeCalendar()
    calendar.insert.mockImplementationOnce(async (identity) => {
      calendar.active.set(identity!.id, { ...identity!, htmlLink: null })
      throw new Error('Network failed after Google saved')
    })
    await expect(applyCalendarEvent(plan, 'user', calendar, now)).rejects.toThrow('Network failed')
    await expect(
      applyCalendarEvent(plan, 'user', calendar, () => plan.occurrences[0].end)
    ).resolves.toMatchObject({ reused: true })
    expect(calendar.busy).toHaveBeenCalledTimes(1)
    expect(calendar.insert).toHaveBeenCalledTimes(1)
  })

  it('recovers an insert race and does not accept a mismatched fingerprint', async () => {
    const calendar = fakeCalendar()
    calendar.insert.mockImplementationOnce(async (identity) => {
      calendar.active.set(identity!.id, { ...identity!, htmlLink: null })
      throw duplicate
    })
    await expect(applyCalendarEvent(plan, 'user', calendar, now)).resolves.toMatchObject({
      reused: true,
    })
    await expect(
      applyCalendarEvent({ ...plan, summary: 'Different event' }, 'user', calendar, now)
    ).rejects.toMatchObject({ status: 409 })
    expect(calendar.insert).toHaveBeenCalledTimes(1)
  })
})
