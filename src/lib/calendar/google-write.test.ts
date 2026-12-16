import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCalendarEvent, listPrimaryCalendarBusy } from '../google-calendar'
import { planCalendarEvent } from './event-plan'

afterEach(() => vi.unstubAllGlobals())

const range = { timeMin: '2027-03-07T14:00:00.000Z', timeMax: '2027-03-07T14:30:00.000Z' }

describe('Google Calendar write adapter', () => {
  it('uses the primary calendar and accepts busy intervals returned under its resolved ID', async () => {
    const fetch = vi.fn().mockResolvedValue(
      Response.json({
        calendars: {
          'calendar@example.test': { busy: [{ start: range.timeMin, end: range.timeMax }] },
        },
      })
    )
    vi.stubGlobal('fetch', fetch)
    await expect(listPrimaryCalendarBusy('token', range)).resolves.toEqual([
      { start: Date.parse(range.timeMin), end: Date.parse(range.timeMax) },
    ])
    expect(fetch).toHaveBeenCalledWith(
      'https://www.googleapis.com/calendar/v3/freeBusy',
      expect.objectContaining({ body: JSON.stringify({ ...range, items: [{ id: 'primary' }] }) })
    )
  })

  it.each([
    {},
    { calendars: { primary: { errors: [{ reason: 'internalError' }], busy: [] } } },
    { calendars: { primary: { busy: [{ start: 'bad-date', end: range.timeMax }] } } },
  ])('does not interpret an incomplete busy response as availability: %j', async (payload) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(payload)))
    await expect(listPrimaryCalendarBusy('token', range)).rejects.toMatchObject({ status: 502 })
  })

  it('writes the exact timestamps, zone, bounded recurrence and retry identity', async () => {
    const identity = { id: 'lsevent', fingerprint: 'fingerprint' }
    const fetch = vi.fn().mockResolvedValue(Response.json({ id: identity.id }))
    vi.stubGlobal('fetch', fetch)
    const plan = planCalendarEvent({
      summary: 'Focus',
      startDateTime: range.timeMin,
      endDateTime: range.timeMax,
      timeZone: 'America/New_York',
      recurrence: 'daily',
      recurrenceCount: 3,
    })
    await createCalendarEvent('token', plan, identity)
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      id: identity.id,
      summary: plan.summary,
      start: { dateTime: range.timeMin, timeZone: plan.timeZone },
      end: { dateTime: range.timeMax, timeZone: plan.timeZone },
      recurrence: ['RRULE:FREQ=DAILY;COUNT=3'],
      extendedProperties: { private: { lifestacksFingerprint: identity.fingerprint } },
    })
  })
})
