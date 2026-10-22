import { describe, expect, it } from 'vitest'
import {
  actionPriorityScore,
  compareActionsByPriority,
  suggestedPointsForScore,
} from './prioritize'

describe('actionPriorityScore', () => {
  it('ranks a severe fear with high payoff above a mild one', () => {
    const high = actionPriorityScore(9, 8)
    const low = actionPriorityScore(3, 4)
    expect(high).toBeGreaterThan(low)
    expect(high).toBe(19.25)
  })

  it('clamps out-of-range impacts', () => {
    expect(actionPriorityScore(40, -2)).toBe(actionPriorityScore(10, 1))
  })
})

describe('suggestedPointsForScore', () => {
  it('maps spreadsheet-style point bands', () => {
    expect(suggestedPointsForScore(21)).toBe(200)
    expect(suggestedPointsForScore(16)).toBe(100)
    expect(suggestedPointsForScore(12)).toBe(50)
    expect(suggestedPointsForScore(8)).toBe(25)
  })
})

describe('compareActionsByPriority', () => {
  it('sorts higher scores first', () => {
    const items = [
      { priority_score: 8, negative_impact: 4, sort_order: 0 },
      { priority_score: 14, negative_impact: 7, sort_order: 1 },
    ]
    const sorted = [...items].sort(compareActionsByPriority)
    expect(sorted[0].priority_score).toBe(14)
  })
})
