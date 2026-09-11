import { describe, expect, it } from 'vitest'
import { ADVISOR_CROSS_MODULE_GUIDELINES } from '@/lib/ai-context/advisory-guidelines'
import { LIFESTACKS_NORTH_STAR, LIFESTACKS_NORTH_STAR_USER } from './north-star'

describe('LifeStacks north star', () => {
  it('is the Advisor’s governing rule', () => {
    expect(LIFESTACKS_NORTH_STAR).toContain('achieve their goals')
    expect(LIFESTACKS_NORTH_STAR).toContain('actual wellness')
    expect(LIFESTACKS_NORTH_STAR_USER).toContain('achieve your goals')
    expect(ADVISOR_CROSS_MODULE_GUIDELINES).toContain(LIFESTACKS_NORTH_STAR)
  })
})
