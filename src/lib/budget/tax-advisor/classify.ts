import { ledgerDisplayAmount } from '@/lib/budget/ledger-display'
import { classifyTransactionForContext } from '@/lib/budget/transaction-context'
import type { BudgetTransactionForActuals } from '@/lib/budget/match-expected-category-actuals'
import type {
  TaxAdvisorActivity,
  TaxAdvisorCategoryRule,
  TaxAdvisorPlannedExpense,
  TaxBucket,
} from './types'

const FEDERAL_TAX_KEYWORDS = [
  'irs treas',
  'irs usataxpymt',
  'usataxpymt',
  'united states treasury',
  'federal tax',
  'estimated tax federal',
  'irs',
]

const STATE_TAX_KEYWORDS = [
  'state tax',
  'franchise tax',
  'dept of revenue',
  'department of revenue',
  'dept of taxation',
  'estimated tax state',
]

export type ClassifiedTaxLine = {
  date: string
  name: string
  amount: number
  kind: 'income' | 'expense' | 'transfer'
  bucket: TaxBucket
  activityName: string | null
}

export type TaxLedgerTotals = {
  scheduleCIncome: number
  scheduleCExpense: number
  rentalIncome: number
  rentalExpense: number
  personalIncome: number
  personalExpense: number
  federalTaxPaid: number
  stateTaxPaid: number
  otherTaxPaid: number
  unassignedIncome: number
  unassignedExpense: number
  byActivity: Array<{
    name: string
    kind: string
    income: number
    expense: number
    net: number
  }>
  samples: ClassifiedTaxLine[]
}

function searchText(tx: BudgetTransactionForActuals): string {
  const plaid = Array.isArray(tx.category) ? tx.category.join(' ') : ''
  return `${tx.name || ''} ${tx.merchant_name || ''} ${plaid}`.toLowerCase()
}

function matchesKeyword(text: string, keyword: string): boolean {
  const needle = keyword.toLowerCase().trim()
  return needle.length >= 2 && text.includes(needle)
}

function defaultBucketForKind(kind: 'income' | 'expense' | 'transfer', text: string): TaxBucket {
  if (kind === 'transfer') return 'transfer_ignore'
  if (FEDERAL_TAX_KEYWORDS.some((keyword) => text.includes(keyword))) {
    return 'tax_payment_federal'
  }
  if (STATE_TAX_KEYWORDS.some((keyword) => text.includes(keyword))) {
    return 'tax_payment_state'
  }
  return kind === 'income' ? 'personal_income' : 'personal_expense'
}

function bucketForActivity(
  kind: TaxAdvisorActivity['kind'],
  txKind: 'income' | 'expense' | 'transfer'
): TaxBucket | null {
  if (txKind === 'transfer') return 'transfer_ignore'
  if (kind === 'schedule_c') {
    return txKind === 'income' ? 'schedule_c_income' : 'schedule_c_expense'
  }
  if (kind === 'schedule_e') {
    return txKind === 'income' ? 'rental_income' : 'rental_expense'
  }
  if (kind === 'personal' || kind === 'w2') {
    return txKind === 'income' ? 'personal_income' : 'personal_expense'
  }
  return null
}

export function classifyTaxTransaction(
  tx: BudgetTransactionForActuals,
  rules: TaxAdvisorCategoryRule[],
  activities: TaxAdvisorActivity[]
): ClassifiedTaxLine {
  const text = searchText(tx)
  const classified = classifyTransactionForContext({
    id: tx.id,
    date: tx.date,
    amount: tx.source_amount != null ? Number(tx.source_amount) : Number(tx.amount),
    name: tx.name || undefined,
    merchant_name: tx.merchant_name || undefined,
    category: tx.category ?? undefined,
    type_override: tx.type_override ?? null,
    amount_override: tx.amount_override ?? null,
  })
  const amount = ledgerDisplayAmount(
    tx.source_amount != null ? Number(tx.source_amount) : Number(tx.amount),
    tx.amount_override ?? null
  )
  const label = String(tx.merchant_name || tx.name || 'Unknown')

  const matchingRule = rules.find((rule) => matchesKeyword(text, rule.keyword))
  if (matchingRule) {
    const activity = activities.find((row) => row.id && row.id === matchingRule.activity_id)
    return {
      date: tx.date,
      name: label,
      amount,
      kind: classified.kind,
      bucket: matchingRule.bucket,
      activityName: activity?.name ?? null,
    }
  }

  const matchingActivity = activities.find((activity) =>
    activity.keywords.some((keyword) => matchesKeyword(text, keyword))
  )
  if (matchingActivity) {
    const bucket =
      bucketForActivity(matchingActivity.kind, classified.kind) ??
      defaultBucketForKind(classified.kind, text)
    return {
      date: tx.date,
      name: label,
      amount,
      kind: classified.kind,
      bucket,
      activityName: matchingActivity.name,
    }
  }

  return {
    date: tx.date,
    name: label,
    amount,
    kind: classified.kind,
    bucket: defaultBucketForKind(classified.kind, text),
    activityName: null,
  }
}

export function summarizeTaxLedger(
  transactions: BudgetTransactionForActuals[],
  rules: TaxAdvisorCategoryRule[],
  activities: TaxAdvisorActivity[],
  planned: TaxAdvisorPlannedExpense[]
): TaxLedgerTotals {
  const totals: TaxLedgerTotals = {
    scheduleCIncome: 0,
    scheduleCExpense: 0,
    rentalIncome: 0,
    rentalExpense: 0,
    personalIncome: 0,
    personalExpense: 0,
    federalTaxPaid: 0,
    stateTaxPaid: 0,
    otherTaxPaid: 0,
    unassignedIncome: 0,
    unassignedExpense: 0,
    byActivity: activities.map((activity) => ({
      name: activity.name,
      kind: activity.kind,
      income: 0,
      expense: 0,
      net: 0,
    })),
    samples: [],
  }

  const lines = transactions.map((tx) => classifyTaxTransaction(tx, rules, activities))
  for (const line of lines) {
    if (line.bucket === 'schedule_c_income') totals.scheduleCIncome += line.amount
    else if (line.bucket === 'schedule_c_expense') totals.scheduleCExpense += line.amount
    else if (line.bucket === 'rental_income') totals.rentalIncome += line.amount
    else if (line.bucket === 'rental_expense') totals.rentalExpense += line.amount
    else if (line.bucket === 'personal_income') totals.personalIncome += line.amount
    else if (line.bucket === 'personal_expense') totals.personalExpense += line.amount
    else if (line.bucket === 'tax_payment_federal') totals.federalTaxPaid += line.amount
    else if (line.bucket === 'tax_payment_state') totals.stateTaxPaid += line.amount
    else if (line.bucket === 'tax_payment_other') totals.otherTaxPaid += line.amount

    if (
      (line.bucket === 'personal_income' || line.bucket === 'personal_expense') &&
      !line.activityName
    ) {
      if (line.kind === 'income') totals.unassignedIncome += line.amount
      if (line.kind === 'expense') totals.unassignedExpense += line.amount
    }

    if (line.activityName) {
      const row = totals.byActivity.find((item) => item.name === line.activityName)
      if (row) {
        if (line.kind === 'income') row.income += line.amount
        if (line.kind === 'expense') row.expense += line.amount
        row.net = row.income - row.expense
      }
    }
  }

  for (const expense of planned) {
    const amount = Number(expense.amount) || 0
    const activity = activities.find((row) => row.id && row.id === expense.activity_id)
    if (activity?.kind === 'schedule_e') totals.rentalExpense += amount
    else totals.scheduleCExpense += amount
    if (activity) {
      const row = totals.byActivity.find((item) => item.name === activity.name)
      if (row) {
        row.expense += amount
        row.net = row.income - row.expense
      }
    }
  }

  totals.samples = lines
    .filter((line) => line.bucket !== 'transfer_ignore')
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 24)

  return totals
}
