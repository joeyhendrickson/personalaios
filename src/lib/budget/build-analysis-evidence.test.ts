import { describe, expect, it } from 'vitest'
import { buildBudgetAnalysisEvidence } from './build-analysis-evidence'

describe('buildBudgetAnalysisEvidence', () => {
  it('classifies Plaid depository signs instead of treating positives as income', () => {
    const evidence = buildBudgetAnalysisEvidence({
      startDate: '2026-09-01',
      endDate: '2026-09-30',
      rules: [],
      transactions: [
        {
          id: 'pay',
          date: '2026-09-05',
          amount: -4200,
          name: 'ACME PAYROLL',
          merchant_name: 'Acme Payroll',
          category: ['Payroll'],
        },
        {
          id: 'kroger',
          date: '2026-09-06',
          amount: 86.4,
          name: 'KROGER',
          merchant_name: 'Kroger',
          category: ['Groceries'],
        },
        {
          id: 'doordash',
          date: '2026-09-07',
          amount: 42.1,
          name: 'DOORDASH',
          merchant_name: 'DoorDash',
          category: ['Food and Drink'],
        },
        {
          id: 'venmo-in',
          date: '2026-09-08',
          amount: -250,
          name: 'VENMO CASHOUT',
          merchant_name: 'Venmo',
        },
        {
          id: 'venmo-out',
          date: '2026-09-09',
          amount: 40,
          name: 'VENMO PAYMENT',
          merchant_name: 'Venmo',
        },
        {
          id: 'xfer',
          date: '2026-09-10',
          amount: 500,
          name: 'TRANSFER TO SAVINGS',
          type_override: 'transfer',
        },
      ],
    })

    expect(evidence.incomeTotal).toBeCloseTo(4450)
    expect(evidence.expenseTotal).toBeCloseTo(168.5)
    expect(evidence.transferTotal).toBeCloseTo(500)
    expect(evidence.netProfit).toBeCloseTo(4281.5)
    expect(evidence.p2p.incomingTotal).toBeCloseTo(250)
    expect(evidence.p2p.outgoingTotal).toBeCloseTo(40)
    expect(evidence.waste.frequentlyEatingOut.total).toBeCloseTo(42.1)
    expect(evidence.waste.foodWaste.grocery_spending).toBeCloseTo(86.4)
    expect(evidence.topIncomeSources[0]?.label).toMatch(/Payroll/i)
    expect(evidence.topExpenseMerchants.map((row) => row.label)).toEqual(
      expect.arrayContaining(['Kroger', 'DoorDash', 'Venmo'])
    )
  })

  it('honors user income overrides even when the Plaid sign looks like an expense', () => {
    const evidence = buildBudgetAnalysisEvidence({
      startDate: '2026-09-01',
      endDate: '2026-09-30',
      rules: [],
      transactions: [
        {
          id: 'side',
          date: '2026-09-12',
          amount: 180,
          name: 'CLIENT PAYMENT STRIPE',
          type_override: 'income',
          amount_override: 180,
        },
      ],
    })

    expect(evidence.incomeTotal).toBe(180)
    expect(evidence.expenseTotal).toBe(0)
    expect(evidence.largestIncome[0]?.name).toMatch(/STRIPE/i)
  })
})
