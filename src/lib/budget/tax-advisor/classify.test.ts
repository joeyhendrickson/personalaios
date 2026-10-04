import { describe, expect, it } from 'vitest'
import { classifyTaxTransaction, summarizeTaxLedger } from './classify'

describe('classifyTaxTransaction', () => {
  it('uses activity keywords before falling back to personal', () => {
    const line = classifyTaxTransaction(
      {
        id: '1',
        date: '2026-03-02',
        amount: -2400,
        name: 'STRIPE PAYOUT CONSULTING',
        merchant_name: 'Stripe',
      },
      [],
      [{ name: 'Advisory LLC', kind: 'schedule_c', keywords: ['stripe'], notes: '', sort_order: 0 }]
    )
    expect(line.bucket).toBe('schedule_c_income')
    expect(line.activityName).toBe('Advisory LLC')
  })

  it('tags IRS payments as federal tax paid', () => {
    const line = classifyTaxTransaction(
      {
        id: '2',
        date: '2026-04-15',
        amount: 3500,
        name: 'IRS USATAXPYMT',
        merchant_name: 'IRS TREAS 310',
      },
      [],
      []
    )
    expect(line.bucket).toBe('tax_payment_federal')
  })
})

describe('summarizeTaxLedger', () => {
  it('adds planned Schedule C expenses into the year total', () => {
    const totals = summarizeTaxLedger(
      [
        {
          id: '1',
          date: '2026-02-01',
          amount: -8000,
          name: 'CLIENT ACH',
          merchant_name: 'Acme',
        },
      ],
      [{ keyword: 'acme', bucket: 'schedule_c_income' }],
      [
        {
          id: 'act-1',
          name: 'Consulting',
          kind: 'schedule_c',
          keywords: ['acme'],
          notes: '',
          sort_order: 0,
        },
      ],
      [{ activity_id: 'act-1', name: 'Laptop', amount: 2000, notes: '' }]
    )

    expect(totals.scheduleCIncome).toBeCloseTo(8000)
    expect(totals.scheduleCExpense).toBeCloseTo(2000)
  })
})
