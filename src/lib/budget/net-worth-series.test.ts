import { describe, expect, it } from 'vitest'
import { manualNetWorthContribution } from './net-worth-series'

describe('manualNetWorthContribution', () => {
  it('counts positive other manual entries as cash, not loans', () => {
    expect(
      manualNetWorthContribution([
        { account_type: 'other', amount: 1500 },
        { account_type: 'asset', amount: 200 },
        { account_type: 'loan', amount: 400 },
      ])
    ).toBe(1300)
  })
})
