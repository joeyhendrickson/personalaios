import { describe, expect, it } from 'vitest'
import { mergeNetWorthWithSnapshots } from './merge-net-worth-series'

describe('mergeNetWorthWithSnapshots', () => {
  it('uses only snapshots when estimated series is flat', () => {
    const estimated = [
      { date: '2026-01-01', netWorth: 50000 },
      { date: '2026-02-01', netWorth: 50000 },
      { date: '2026-03-01', netWorth: 50000 },
    ]
    const snapshots = [
      { date: '2026-01-15', netWorth: 48000 },
      { date: '2026-02-20', netWorth: 52000 },
      { date: '2026-03-10', netWorth: 54000 },
    ]
    expect(mergeNetWorthWithSnapshots(estimated, snapshots)).toEqual(snapshots)
  })

  it('overlays snapshots onto varying estimates', () => {
    const estimated = [
      { date: '2026-01-01', netWorth: 10000 },
      { date: '2026-02-01', netWorth: 11000 },
    ]
    const snapshots = [{ date: '2026-02-01', netWorth: 11500 }]
    const merged = mergeNetWorthWithSnapshots(estimated, snapshots)
    expect(merged.find((p) => p.date === '2026-02-01')?.netWorth).toBe(11500)
    expect(merged.find((p) => p.date === '2026-01-01')?.netWorth).toBe(10000)
  })
})
