import { describe, expect, it } from 'vitest'
import { inferMaxMonthlyRevenueUsd, reconcileMonthlyRevenueUsd } from './revenue-estimate'

const AIRBNB_TALKS = `I have the ability to give talks about AirBnB (along with a guide/book) and charge for those management talks or sessions about building $5,000 - $10,000 per month in revenue on AirBnB, and charge about $100 per workshop, up to 30 people, with a $300 per month program for developing AirBnB launch and property management per user`

describe('inferMaxMonthlyRevenueUsd', () => {
  it('multiplies per-user monthly price by max users in the same offer', () => {
    const text = `ai to sell as subscriptions ($400 per month per user, which includes direct coaching for life transformation, with a 1 hour per weekend group call and 1-on-1 call, up to about 20 users max)`
    expect(inferMaxMonthlyRevenueUsd(text)).toBe(8000)
  })

  it('reads flat monthly when no capacity', () => {
    expect(inferMaxMonthlyRevenueUsd('Freelance retainer at $3,500/month for one client')).toBe(
      3500
    )
  })

  it('does not treat client outcome dollars as seller revenue', () => {
    expect(inferMaxMonthlyRevenueUsd(AIRBNB_TALKS)).toBeLessThan(20_000)
    expect(inferMaxMonthlyRevenueUsd(AIRBNB_TALKS)).toBeGreaterThanOrEqual(3000)
  })

  it('sums workshop capacity and subscription per user when split across clauses', () => {
    const total = inferMaxMonthlyRevenueUsd(AIRBNB_TALKS)
    expect(total).toBe(3300)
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

  it('rejects runaway LLM totals when clause math is modest', () => {
    expect(reconcileMonthlyRevenueUsd(300_000, AIRBNB_TALKS)).toBe(3300)
  })
})
