import { describe, expect, it } from 'vitest'
import {
  firstOccurrenceFitsWindow,
  MAX_CALENDAR_OCCURRENCES,
  planCalendarEvent,
  previewCalendarBlocks,
} from './event-plan'

const event = {
  summary: 'Focus',
  startDateTime: '2027-03-07T09:00:00',
  endDateTime: '2027-03-07T09:30:00',
  timeZone: 'America/New_York',
}
const suggestion = {
  id: 'a',
  title: 'Focus',
  description: 'Work',
  weekday: 'sun',
  start_time: '09:00',
  duration_minutes: 30,
  recurrence: 'weekly' as const,
}

describe('Calendar preview', () => {
  const now = new Date('2027-03-07T15:00:00Z')

  it('previews no blocks when nothing is selected', () => {
    expect(previewCalendarBlocks([suggestion], event.timeZone, now)).toEqual([])
  })

  it('previews only selected, unapplied blocks with exact dates and times', () => {
    const preview = previewCalendarBlocks(
      [
        suggestion,
        { ...suggestion, id: 'b', selected: true },
        { ...suggestion, id: 'c', selected: true, added: true },
      ],
      event.timeZone,
      now
    )
    expect(preview.map(({ id }) => id)).toEqual(['b'])
    expect(preview[0].plan).toMatchObject({
      startDateTime: '2027-03-14T13:00:00.000Z',
      endDateTime: '2027-03-14T13:30:00.000Z',
      timeZone: event.timeZone,
      recurrence: 'weekly',
      recurrenceCount: MAX_CALENDAR_OCCURRENCES,
    })
    expect(planCalendarEvent(preview[0].plan)).toEqual(preview[0].plan)
  })

  it('rejects invalid recommendation times and durations without substituting defaults', () => {
    for (const patch of [
      { start_time: '25:00' },
      { weekday: 'toString' },
      { duration_minutes: 0 },
    ]) {
      expect(() =>
        previewCalendarBlocks([{ ...suggestion, ...patch, selected: true }], event.timeZone, now)
      ).toThrow('Focus:')
    }
  })

  it('uses the displayed local end time when checking the assigned window', () => {
    const [block] = previewCalendarBlocks(
      [
        {
          ...suggestion,
          start_time: '01:30',
          duration_minutes: 60,
          selected: true,
          recurrence: 'none',
        },
      ],
      event.timeZone,
      new Date('2027-03-13T21:00:00Z')
    )
    expect(block.plan.endDateTime).toBe('2027-03-14T07:30:00.000Z')
    expect(
      firstOccurrenceFitsWindow(block.plan, {
        id: 'sun',
        days: ['sun'],
        start_hour: 1,
        end_hour: 3,
      })
    ).toBe(false)
    expect(
      firstOccurrenceFitsWindow(block.plan, {
        id: 'sun',
        days: ['sun'],
        start_hour: 1,
        end_hour: 4,
      })
    ).toBe(true)
  })
})

describe('Calendar event validation', () => {
  it.each([
    { startDateTime: '2027-02-29T09:00:00' },
    { startDateTime: '2027-03-07T24:00:00' },
    { endDateTime: '2027-03-07T08:30:00' },
    { endDateTime: '2027-03-07T09:00:00' },
    { endDateTime: '2027-03-07T09:00:30' },
    { endDateTime: '2027-03-08T09:01:00' },
    { timeZone: 'Mars/Olympus' },
    { recurrence: 'monthly' },
    { recurrence: 'daily', recurrenceCount: MAX_CALENDAR_OCCURRENCES + 1 },
    { recurrence: 'daily', recurrenceCount: '8' },
    { recurrence: 'weekly', recurrenceCount: 1 },
    { recurrence: 'none', recurrenceCount: 2 },
    { operationId: 'not-a-uuid' },
  ])('rejects %j', (patch) => {
    expect(() => planCalendarEvent({ ...event, ...patch })).toThrow()
  })

  it('still accepts the original local-wall-clock input and offset timestamps', () => {
    expect(planCalendarEvent(event)).toMatchObject({
      startDateTime: '2027-03-07T14:00:00.000Z',
      endDateTime: '2027-03-07T14:30:00.000Z',
      recurrence: 'none',
      recurrenceCount: 1,
    })
    expect(
      planCalendarEvent({
        ...event,
        startDateTime: '2027-03-07T09:00:00-05:00',
        endDateTime: '2027-03-07T14:30:00Z',
      })
    ).toEqual(planCalendarEvent(event))
  })

  it('keeps the same weekly local time across a daylight-saving transition', () => {
    const plan = planCalendarEvent({ ...event, recurrence: 'weekly', recurrenceCount: 2 })
    expect(plan.occurrences.map(({ start }) => new Date(start).toISOString())).toEqual([
      '2027-03-07T14:00:00.000Z',
      '2027-03-14T13:00:00.000Z',
    ])
  })

  it('rejects ambiguous local times and missing or duration-changing later occurrences', () => {
    expect(() =>
      planCalendarEvent({
        ...event,
        startDateTime: '2027-11-07T01:15:00',
        endDateTime: '2027-11-07T01:45:00',
      })
    ).toThrow(/ambiguous/)
    expect(() =>
      planCalendarEvent({
        ...event,
        startDateTime: '2027-03-13T02:15:00',
        endDateTime: '2027-03-13T02:45:00',
        recurrence: 'daily',
      })
    ).toThrow(/2027-03-14 02:15.*does not exist/)
    expect(() =>
      planCalendarEvent({
        ...event,
        startDateTime: '2027-03-13T01:30:00',
        endDateTime: '2027-03-13T03:30:00',
        recurrence: 'daily',
      })
    ).toThrow(/crosses a clock change/)
  })
})
