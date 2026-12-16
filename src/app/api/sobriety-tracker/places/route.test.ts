import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from './route'
import { sobrietyLocalDay } from '@/lib/sobriety/local-day'

const db = vi.hoisted(() => ({
  logWrite: vi.fn(),
  logResult: vi.fn(),
  visitWrite: vi.fn(),
  placeWrite: vi.fn(),
}))

vi.mock('@/lib/sobriety/award', () => ({ syncSobrietyBadges: async () => [] }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'user-id' } } }) },
    from: (table: string) => {
      if (table === 'sobriety_influence_places') return { upsert: db.placeWrite }
      if (table === 'sobriety_daily_logs') return { upsert: db.logWrite }
      if (table === 'sobriety_place_visits') return { insert: db.visitWrite }
      throw new Error(`Unexpected table: ${table}`)
    },
  }),
}))

const place = {
  merchant_name: 'Local pub',
  category: 'bar',
  sample_dates: ['2026-12-01', '2026-12-02'],
}

function request(...places: unknown[]) {
  return new NextRequest('http://localhost/api/sobriety-tracker/places', {
    method: 'POST',
    body: JSON.stringify({ places }),
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  db.placeWrite.mockReturnValue({
    select: () => ({ single: async () => ({ data: { id: 'place-id' } }) }),
  })
  db.logWrite.mockReturnValue({ select: () => ({ maybeSingle: db.logResult }) })
  db.logResult.mockResolvedValue({ data: { id: 'log-id' } })
  db.visitWrite.mockResolvedValue({})
})

describe('Sobriety venue review', () => {
  it('does not make a log entry from a visit, even with the legacy bulk flag', async () => {
    const response = await POST(request({ ...place, add_dates_to_log: true }))
    expect(response.status).toBe(200)
    expect(db.logWrite).not.toHaveBeenCalled()
    expect(db.visitWrite).toHaveBeenCalledTimes(2)
    expect(db.visitWrite).toHaveBeenCalledWith(expect.objectContaining({ added_to_log: false }))
  })

  it('only writes individually confirmed dates with their explicit drink count', async () => {
    const response = await POST(
      request({ ...place, confirmed_drinks: [{ date: '2026-12-02', count: 3 }] })
    )
    expect(await response.json()).toMatchObject({ addedLogDates: ['2026-12-02'] })
    expect(db.logWrite).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ log_date: '2026-12-02', drink_count: 3 }),
      { onConflict: 'user_id,log_date', ignoreDuplicates: true }
    )
  })

  it('reports an existing check-in as unchanged rather than overwriting it', async () => {
    // PostgREST returns no row for INSERT ... ON CONFLICT DO NOTHING.
    db.logResult.mockResolvedValue({ data: null, error: null })
    const response = await POST(
      request({ ...place, confirmed_drinks: [{ date: '2026-12-01', count: 1 }] })
    )
    expect(await response.json()).toMatchObject({
      addedLogDates: [],
      unchangedLogDates: ['2026-12-01'],
    })
    expect(db.visitWrite).toHaveBeenCalledWith(expect.objectContaining({ added_to_log: false }))
  })

  it('rejects confirmations outside the visit dates and duplicate days before writing', async () => {
    expect(
      (await POST(request({ ...place, confirmed_drinks: [{ date: '2026-12-03', count: 1 }] })))
        .status
    ).toBe(400)
    const entry = { ...place, confirmed_drinks: [{ date: '2026-12-01', count: 1 }] }
    expect((await POST(request(entry, { ...entry, merchant_name: 'Other pub' }))).status).toBe(400)
    expect(db.placeWrite).not.toHaveBeenCalled()
  })
})

describe('Sobriety check-in date', () => {
  it('follows the local calendar day on either side of UTC', () => {
    expect(sobrietyLocalDay('America/Los_Angeles', new Date('2026-12-02T03:00:00Z'))).toBe(
      '2026-12-01'
    )
    expect(sobrietyLocalDay('Asia/Tokyo', new Date('2026-12-01T22:00:00Z'))).toBe('2026-12-02')
  })

  it('uses UTC for older callers and invalid time zones', () => {
    const now = new Date('2026-12-02T03:00:00Z')
    expect(sobrietyLocalDay(undefined, now)).toBe('2026-12-02')
    expect(sobrietyLocalDay('Not/AZone', now)).toBe('2026-12-02')
  })
})
