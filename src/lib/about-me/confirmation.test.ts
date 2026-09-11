import { describe, expect, it } from 'vitest'
import {
  canUnlockMyersBriggs,
  canUnlockRecommendations,
  formatAboutMeConfirmationGuidance,
  isHighPersonalityConfidence,
} from './confirmation'
import { estimatePersonalityConfidence } from './attributes'

describe('personality confirmation gates', () => {
  it('requires 90% confidence before Advisor confirmation language appears', () => {
    expect(isHighPersonalityConfidence(0.89)).toBe(false)
    expect(isHighPersonalityConfidence(0.9)).toBe(true)
    expect(
      formatAboutMeConfirmationGuidance({
        personalityConfidence: 0.89,
        confirmationCount: 3,
        attributes: ['steadfast'],
      })
    ).toBeNull()
    expect(
      formatAboutMeConfirmationGuidance({
        personalityConfidence: 0.92,
        confirmationCount: 3,
        attributes: ['steadfast'],
      })
    ).toContain('ABOUT ME CONFIRMATION')
  })

  it('unlocks Myers-Briggs and media only after 10 matches and 90% confidence', () => {
    expect(canUnlockMyersBriggs({ confirmationCount: 10, personalityConfidence: 0.89 })).toBe(false)
    expect(canUnlockMyersBriggs({ confirmationCount: 9, personalityConfidence: 0.95 })).toBe(false)
    expect(canUnlockMyersBriggs({ confirmationCount: 10, personalityConfidence: 0.9 })).toBe(true)
    expect(canUnlockRecommendations({ confirmationCount: 10, personalityConfidence: 0.9 })).toBe(
      true
    )
  })

  it('can reach 90% from a rich generated archive without zodiac', () => {
    expect(
      estimatePersonalityConfidence({
        totalWords: 3200,
        documentCount: 4,
        sourceTypes: 3,
        attributeCount: 6,
        zodiacResolved: false,
        hasNarrativeSummary: true,
      })
    ).toBeGreaterThanOrEqual(0.9)
    expect(
      estimatePersonalityConfidence({
        totalWords: 400,
        documentCount: 1,
        sourceTypes: 1,
        attributeCount: 2,
        zodiacResolved: false,
        hasNarrativeSummary: false,
      })
    ).toBeLessThan(0.9)
  })
})
