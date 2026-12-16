import { describe, expect, it } from 'vitest'
import {
  compareWeeklyCashFlow,
  completedCashFlowWeeks,
  type CashFlowTransaction,
} from './weekly-cash-flow'

const periods = completedCashFlowWeeks(new Date(2026, 11, 15, 20))
const row = (id: string, week: 'current' | 'previous', fields: Partial<CashFlowTransaction> = {}) =>
  ({
    id,
    date: periods[week].end,
    name: id,
    amount: 10,
    account_currency_code: 'USD',
    type_override: 'expense',
    ...fields,
  }) satisfies CashFlowTransaction

describe('completedCashFlowWeeks', () => {
  it('uses adjacent, complete Monday–Sunday weeks even on Sunday and across New Year', () => {
    const sunday = completedCashFlowWeeks(new Date(2026, 0, 4, 23, 59))
    expect(sunday).toEqual({
      current: { start: '2025-12-22', end: '2025-12-28' },
      previous: { start: '2025-12-15', end: '2025-12-21' },
    })
    expect(completedCashFlowWeeks(new Date(2026, 0, 5))).toEqual({
      current: { start: '2025-12-29', end: '2026-01-04' },
      previous: sunday.current,
    })
  })

  it('uses calendar days across a daylight-saving boundary', () => {
    expect(completedCashFlowWeeks(new Date(2026, 2, 9))).toEqual({
      current: { start: '2026-03-02', end: '2026-03-08' },
      previous: { start: '2026-02-23', end: '2026-03-01' },
    })
  })
})

describe('compareWeeklyCashFlow', () => {
  it('ranks the three biggest absolute impacts with grouped amounts and exact evidence on both sides', () => {
    const rows = [
      row('salary-now', 'current', { name: 'Monthly pay', amount: 170, type_override: 'income' }),
      row('salary-then', 'previous', { name: 'Monthly pay', amount: 100, type_override: 'income' }),
      row('grocery-then', 'previous', { merchant_name: 'Fresh Market', amount: 20 }),
      row('grocery-now-a', 'current', { merchant_name: ' Fresh  Market ', amount: 30 }),
      row('grocery-now-b', 'current', { merchant_name: 'fresh market', amount: 40 }),
      row('rent-then', 'previous', { merchant_name: 'Storage', amount: 40 }),
      row('small', 'current', { amount: 5 }),
      row('last-week-start', 'current', {
        date: periods.current.start,
        merchant_name: 'Fresh Market',
        amount: 2,
      }),
      row('out-of-range', 'current', { date: '2026-12-14', amount: 99_999 }),
    ]
    const result = compareWeeklyCashFlow(rows, [], periods)
    expect(result.hasBothWeeks).toBe(true)
    expect(result.changes).toMatchObject([
      {
        label: 'Monthly pay',
        currentCents: 17000,
        previousCents: 10000,
        netImpactCents: 7000,
        currentIds: ['salary-now'],
        previousIds: ['salary-then'],
      },
      {
        label: 'Fresh Market',
        currentCents: 7200,
        previousCents: 2000,
        netImpactCents: -5200,
        currentIds: ['grocery-now-a', 'grocery-now-b', 'last-week-start'],
        previousIds: ['grocery-then'],
      },
      {
        label: 'Storage',
        currentCents: 0,
        previousCents: 4000,
        netImpactCents: 4000,
        currentIds: [],
        previousIds: ['rent-then'],
      },
    ])
  })

  it('honors rules and row corrections while omitting pending, duplicate, foreign and transfer rows', () => {
    const result = compareWeeklyCashFlow(
      [
        row('old', 'previous', { name: 'Side gig', amount: 5, type_override: null }),
        row('pending-copy', 'current', {
          name: 'Side gig',
          amount: 40,
          pending: true,
          transaction_id: 'p1',
        }),
        row('posted', 'current', {
          name: 'Side gig',
          source_amount: -500,
          amount: 20,
          amount_override: 20,
          type_override: null,
          transaction_id: 'p1',
        }),
        row('explicit', 'current', { name: 'Side gig', amount: 30 }),
        row('pending', 'current', { amount: 900, pending: true }),
        row('transfer', 'current', { amount: 1000, type_override: 'transfer' }),
        row('foreign-account', 'current', {
          iso_currency_code: 'USD',
          account_currency_code: 'CAD',
          amount: 10_000,
        }),
        row('foreign-row', 'current', { iso_currency_code: 'EUR', amount: 10_000 }),
        row('unknown', 'current', { account_currency_code: null, amount: 10_000 }),
      ],
      [{ keyword: 'side gig', transaction_type: 'income' }],
      periods
    )
    expect(result.omittedCurrencyCount).toBe(3)
    expect(result.changes).toMatchObject([
      { kind: 'expense', netImpactCents: -3000, currentIds: ['explicit'] },
      { kind: 'income', netImpactCents: 1500, currentIds: ['posted'], previousIds: ['old'] },
    ])
  })

  it('does not turn a missing week into zero, but allows zero cash flow when only transfers posted', () => {
    const active = row('posted', 'current', { amount: 20 })
    expect(
      compareWeeklyCashFlow([active, row('pending', 'previous', { pending: true })], [], periods)
    ).toMatchObject({ hasBothWeeks: false, changes: [], previousPostedCount: 0 })
    expect(
      compareWeeklyCashFlow(
        [active, row('transfer', 'previous', { type_override: 'transfer' })],
        [],
        periods
      )
    ).toMatchObject({ hasBothWeeks: true, changes: [{ netImpactCents: -2000 }] })
  })

  it('does not report rounding noise as a change', () => {
    const purchase = { merchant_name: 'Market' }
    expect(
      compareWeeklyCashFlow(
        [
          row('a', 'current', { ...purchase, amount: 0.1 }),
          row('b', 'current', { ...purchase, amount: 0.2 }),
          row('c', 'previous', { ...purchase, amount: 0.3 }),
        ],
        [],
        periods
      )
    ).toMatchObject({ hasBothWeeks: true, changes: [] })
  })
})
