import { describe, expect, it } from 'vitest'
import { inferMaxMonthlyRevenueUsd, reconcileMonthlyRevenueUsd } from './revenue-estimate'

describe('inferMaxMonthlyRevenueUsd', () => {
  it('multiplies per-user monthly price by max users', () => {
    const text = `ai to sell as subscriptions ($400 per month per user, which includes direct coaching for life transformation, with a 1 hour per weekend group call and 1-on-1 call, up to about 20 users max)`
    expect(inferMaxMonthlyRevenueUsd(text)).toBe(8000)
  })

  it('reads flat monthly when no capacity', () => {
    expect(inferMaxMonthlyRevenueUsd('Freelance retainer at $3,500/month for one client')).toBe(
      3500
    )
  })
})

describe('reconcileMonthlyRevenueUsd', () => {
  it('corrects LLM per-seat mistake to full capacity', () => {
    const text = '$400 per month per user, up to 20 users max'
    expect(reconcileMonthlyRevenueUsd(1500, text)).toBe(8000)
    expect(reconcileMonthlyRevenueUsd(400, text)).toBe(8000)
  })

  it('keeps higher LLM estimate when already correct', () => {
    const text = '$400 per month per user, up to 20 users max'
    expect(reconcileMonthlyRevenueUsd(9000, text)).toBe(9000)
  })
})
