import { describe, expect, it } from 'vitest'
import { applyAiCostUserDisplayMarkup, AI_COST_USER_DISPLAY_MULTIPLIER } from './ai-cost-display'

describe('applyAiCostUserDisplayMarkup', () => {
  it('is estimated token cost times four', () => {
    expect(AI_COST_USER_DISPLAY_MULTIPLIER).toBe(4)
    expect(applyAiCostUserDisplayMarkup(0.4392)).toBe(1.76)
    expect(applyAiCostUserDisplayMarkup(1)).toBe(4)
  })
})
