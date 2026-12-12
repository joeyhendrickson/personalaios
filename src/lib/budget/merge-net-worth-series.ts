import type { NetWorthPoint } from '@/lib/budget/net-worth-series'

function isFlatSeries(points: NetWorthPoint[]): boolean {
  if (points.length < 2) return true
  const first = points[0]!.netWorth
  return points.every((p) => p.netWorth === first)
}

/**
 * Prefer stored snapshots when transaction backfill is flat or missing.
 * Snapshots override estimated values on the same date.
 */
export function mergeNetWorthWithSnapshots(
  estimated: NetWorthPoint[],
  snapshots: NetWorthPoint[]
): NetWorthPoint[] {
  if (snapshots.length === 0) return estimated

  const sortedSnaps = [...snapshots].sort((a, b) => a.date.localeCompare(b.date))

  if (isFlatSeries(estimated)) {
    return sortedSnaps
  }

  const firstSnap = sortedSnaps[0]!.date
  const byDate = new Map<string, number>()

  for (const p of estimated) {
    if (p.date < firstSnap) byDate.set(p.date, p.netWorth)
  }
  for (const p of sortedSnaps) {
    byDate.set(p.date, p.netWorth)
  }

  const lastEst = estimated[estimated.length - 1]
  if (lastEst && !byDate.has(lastEst.date)) {
    byDate.set(lastEst.date, lastEst.netWorth)
  }

  return [...byDate.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, netWorth]) => ({ date, netWorth }))
}
