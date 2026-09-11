import { describe, expect, it } from 'vitest'
import { computeUnderstanding, levelFromScore } from './understanding'

const base = {
  documentCount: 0,
  totalWords: 0,
  sourceTypes: 0,
  hasPersonalitySummary: false,
  attributeCount: 0,
  personalityConfidence: 0,
  modulesWithData: 0,
  dashboardActivity: 0,
  advisorTurns: 0,
  recentAdvisorDays: 0,
  daysSinceLastActivity: 40,
  confirmationCount: 0,
  weeklyStreak: 0,
}

describe('computeUnderstanding', () => {
  it('stays in building without archive or advisor use', () => {
    const snap = computeUnderstanding(base)
    expect(snap.level).toBe('building')
    expect(snap.score).toBeLessThan(50)
    expect(snap.myersBriggsUnlocked).toBe(false)
    expect(snap.quests.length).toBeGreaterThan(0)
  })

  it('can reach basic understanding with files, a stack, dashboard motion, and some chat', () => {
    const snap = computeUnderstanding({
      ...base,
      documentCount: 3,
      totalWords: 1800,
      sourceTypes: 2,
      hasPersonalitySummary: true,
      attributeCount: 5,
      personalityConfidence: 0.62,
      modulesWithData: 2,
      dashboardActivity: 3,
      advisorTurns: 8,
      recentAdvisorDays: 3,
      daysSinceLastActivity: 2,
      confirmationCount: 2,
      weeklyStreak: 1,
    })
    expect(snap.score).toBeGreaterThanOrEqual(50)
    expect(snap.level).toBe('basic')
  })

  it('drops a tier when the user goes quiet', () => {
    const active = computeUnderstanding({
      ...base,
      documentCount: 8,
      totalWords: 8000,
      sourceTypes: 5,
      hasPersonalitySummary: true,
      attributeCount: 8,
      personalityConfidence: 0.93,
      modulesWithData: 8,
      dashboardActivity: 8,
      advisorTurns: 40,
      recentAdvisorDays: 8,
      daysSinceLastActivity: 1,
      confirmationCount: 10,
      weeklyStreak: 4,
    })
    expect(active.level).toBe('deep')

    const stale = computeUnderstanding({
      documentCount: 8,
      totalWords: 8000,
      sourceTypes: 5,
      hasPersonalitySummary: true,
      attributeCount: 8,
      personalityConfidence: 0.93,
      modulesWithData: 8,
      dashboardActivity: 8,
      advisorTurns: 40,
      recentAdvisorDays: 8,
      confirmationCount: 10,
      weeklyStreak: 4,
      daysSinceLastActivity: 10,
    })
    expect(stale.score).toBeLessThanOrEqual(89)
    expect(stale.level).not.toBe('deep')
  })

  it('requires confirmations and breadth to reach deep understanding', () => {
    const withoutConfirmations = computeUnderstanding({
      documentCount: 8,
      totalWords: 8000,
      sourceTypes: 5,
      hasPersonalitySummary: true,
      attributeCount: 8,
      personalityConfidence: 0.93,
      modulesWithData: 8,
      dashboardActivity: 8,
      advisorTurns: 40,
      recentAdvisorDays: 8,
      daysSinceLastActivity: 1,
      confirmationCount: 2,
      weeklyStreak: 4,
    })
    expect(withoutConfirmations.score).toBeLessThan(90)

    const deep = computeUnderstanding({
      documentCount: 8,
      totalWords: 8000,
      sourceTypes: 5,
      hasPersonalitySummary: true,
      attributeCount: 8,
      personalityConfidence: 0.93,
      modulesWithData: 8,
      dashboardActivity: 8,
      advisorTurns: 40,
      recentAdvisorDays: 8,
      daysSinceLastActivity: 1,
      confirmationCount: 10,
      weeklyStreak: 4,
    })
    expect(deep.level).toBe('deep')
    expect(deep.myersBriggsUnlocked).toBe(true)
    expect(deep.recommendationsUnlocked).toBe(true)
  })
})

describe('levelFromScore', () => {
  it('uses 50 / 75 / 90 thresholds', () => {
    expect(levelFromScore(49)).toBe('building')
    expect(levelFromScore(50)).toBe('basic')
    expect(levelFromScore(75)).toBe('advanced')
    expect(levelFromScore(90)).toBe('deep')
  })
})
