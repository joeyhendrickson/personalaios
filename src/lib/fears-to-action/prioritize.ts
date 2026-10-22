export function clampImpact(value: number, fallback = 5): number {
  const n = Number.isFinite(value) ? Math.round(value) : fallback
  return Math.min(10, Math.max(1, n))
}

/** Higher score = do this sooner. Severity of the fear plus payoff of resolving it. */
export function actionPriorityScore(negativeImpact: number, positiveImpact: number): number {
  const n = clampImpact(negativeImpact)
  const p = clampImpact(positiveImpact)
  return Math.round((n * 1.25 + p) * 100) / 100
}

export function suggestedPointsForScore(score: number): number {
  if (score >= 20) return 200
  if (score >= 16) return 100
  if (score >= 12) return 50
  return 25
}

export function compareActionsByPriority<
  T extends { priority_score: number; negative_impact: number; sort_order: number },
>(a: T, b: T): number {
  if (b.priority_score !== a.priority_score) return b.priority_score - a.priority_score
  if (b.negative_impact !== a.negative_impact) return b.negative_impact - a.negative_impact
  return a.sort_order - b.sort_order
}

export function minutesBetween(startedAt: string, endedAt: Date = new Date()): number {
  const start = new Date(startedAt).getTime()
  if (!Number.isFinite(start)) return 0
  return Math.max(1, Math.round((endedAt.getTime() - start) / 60000))
}
