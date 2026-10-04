import { describe, expect, it } from 'vitest'
import {
  applyBrackets,
  estimateTaxSituation,
  federalIncomeTax2026,
  selfEmploymentTax,
  standardDeduction2026,
} from './estimate'

describe('federalIncomeTax2026', () => {
  it('taxes only the 10% bracket for low single taxable income', () => {
    expect(federalIncomeTax2026(10000, 'single')).toBeCloseTo(1000)
    expect(standardDeduction2026('single')).toBe(16100)
  })

  it('stacks brackets for single filers', () => {
    const tax = applyBrackets(20000, [
      { upTo: 12400, rate: 0.1 },
      { upTo: 50400, rate: 0.12 },
      { upTo: Infinity, rate: 0.22 },
    ])
    expect(tax).toBeCloseTo(12400 * 0.1 + 7600 * 0.12)
  })
})

describe('selfEmploymentTax', () => {
  it('applies 15.3% to 92.35% of Schedule C profit', () => {
    const se = selfEmploymentTax(100000)
    expect(se.seTaxable).toBeCloseTo(92350)
    expect(se.total).toBeCloseTo(92350 * 0.153)
    expect(se.deductibleHalf).toBeCloseTo(se.total / 2)
  })
})

describe('estimateTaxSituation', () => {
  it('reduces federal due when ordinary business expenses lower Schedule C net', () => {
    const before = estimateTaxSituation({
      filingStatus: 'single',
      state: 'TX',
      includeQbi: true,
      includeSelfEmployment: true,
      w2Income: 0,
      scheduleCNet: 120000,
      scheduleENet: 18000,
      personalIncome: 0,
      federalPaid: 0,
      statePaid: 0,
    })
    const after = estimateTaxSituation({
      filingStatus: 'single',
      state: 'TX',
      includeQbi: true,
      includeSelfEmployment: true,
      w2Income: 0,
      scheduleCNet: 100000,
      scheduleENet: 18000,
      personalIncome: 0,
      federalPaid: 0,
      statePaid: 0,
    })

    expect(before.federalDue).toBeGreaterThan(after.federalDue)
    expect(after.stateDue).toBe(0)
    expect(after.seTax).toBeGreaterThan(0)
    expect(after.qbiDeduction).toBeGreaterThan(0)
  })
})
