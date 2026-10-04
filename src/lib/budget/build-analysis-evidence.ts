import { ledgerDisplayAmount } from './ledger-display'
import { classifyTransactionForContext } from './transaction-context'
import type {
  BudgetTransactionForActuals,
  TransactionRuleForActuals,
} from './match-expected-category-actuals'

export type AnalysisEvidenceTransaction = BudgetTransactionForActuals & {
  bank_accounts?: BudgetTransactionForActuals['bank_accounts']
}

export type AnalysisMerchantRollup = {
  label: string
  total: number
  count: number
  share: number
}

export type AnalysisEvidenceLine = {
  date: string
  name: string
  amount: number
  category?: string
  kind: 'income' | 'expense' | 'transfer'
}

export type AnalysisWasteArea = {
  name: string
  total: number
  transaction_count: number
  sample_merchants: string[]
}

export type BudgetAnalysisEvidence = {
  periodDays: number
  incomeTotal: number
  expenseTotal: number
  transferTotal: number
  netProfit: number
  incomeCount: number
  expenseCount: number
  transferCount: number
  transactionCount: number
  monthlyIncomeRunRate: number
  monthlyExpenseRunRate: number
  monthlyNetRunRate: number
  profitMarginPct: number | null
  topExpenseMerchants: AnalysisMerchantRollup[]
  topIncomeSources: AnalysisMerchantRollup[]
  recurringExpenses: Array<AnalysisMerchantRollup & { avg: number }>
  largestExpenses: AnalysisEvidenceLine[]
  largestIncome: AnalysisEvidenceLine[]
  topCategories: Array<{ name: string; amount: number }>
  concentration: {
    top5ExpenseShare: number
    largestMerchant: string | null
    largestMerchantShare: number
  }
  p2p: {
    incomingTotal: number
    outgoingTotal: number
    incomingCount: number
    outgoingCount: number
    incomingSamples: AnalysisEvidenceLine[]
  }
  waste: {
    frequentlyEatingOut: AnalysisWasteArea
    impulseOnlineBuying: AnalysisWasteArea
    unusedMembershipsSubscriptions: AnalysisWasteArea
    convenienceFoodsDrinks: AnalysisWasteArea
    foodWaste: AnalysisWasteArea & { grocery_spending: number; estimated_waste: number }
    totalWasteSpending: number
  }
  subscriptions: AnalysisEvidenceLine[]
  missingSubscriptions: Array<{ name: string; amount: number; date: string }>
  subscriptionTotal: number
}

const P2P_KEYWORDS = ['venmo', 'paypal', 'zelle']

const SUBSCRIPTION_KEYWORDS = [
  'subscription',
  'recurring',
  'monthly',
  'premium',
  'netflix',
  'spotify',
  'amazon prime',
  'adobe',
  'microsoft',
  'apple.com/bill',
  'youtube premium',
  'hulu',
  'disney+',
  'icloud',
]

const WASTE_KEYWORDS = {
  frequentlyEatingOut: [
    'restaurant',
    'dining',
    'cafe',
    'coffee shop',
    'starbucks',
    'doordash',
    'uber eats',
    'grubhub',
    'chipotle',
    'mcdonald',
    'wendy',
    'taco bell',
    'chick-fil',
    'panera',
    'dunkin',
    'pizza',
    'bar and grill',
  ],
  impulseOnlineBuying: [
    'amazon',
    'amzn',
    'ebay',
    'etsy',
    'shein',
    'temu',
    'walmart.com',
    'target.com',
    'shopify',
    'paypal *',
  ],
  unusedMembershipsSubscriptions: [
    'subscription',
    'membership',
    'netflix',
    'spotify',
    'hulu',
    'disney',
    'gym',
    'planet fitness',
    'apple.com/bill',
    'icloud',
  ],
  convenienceFoodsDrinks: [
    'convenience store',
    '7-eleven',
    'circle k',
    'wawa',
    'sheetz',
    'vending',
    'energy drink',
    'red bull',
    'gas station',
    'quick mart',
  ],
  grocery: [
    'grocery',
    'supermarket',
    'walmart',
    'kroger',
    'safeway',
    'whole foods',
    'trader joe',
    'aldi',
    'costco',
    'sams club',
    'publix',
  ],
}

function inclusivePeriodDays(startDate: string, endDate: string): number {
  const start = Date.parse(`${startDate}T00:00:00`)
  const end = Date.parse(`${endDate}T00:00:00`)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 30
  return Math.max(1, Math.round((end - start) / 86_400_000) + 1)
}

function money(n: number): string {
  return `$${n.toFixed(2)}`
}

function transactionLabel(tx: AnalysisEvidenceTransaction): string {
  return String(tx.merchant_name || tx.name || 'Unknown').slice(0, 80)
}

function categoryLabel(tx: AnalysisEvidenceTransaction): string {
  if (Array.isArray(tx.category) && tx.category[0]) return String(tx.category[0])
  if (typeof tx.category === 'string' && tx.category) return tx.category
  return 'Uncategorized'
}

function searchText(tx: AnalysisEvidenceTransaction): string {
  const plaid = Array.isArray(tx.category) ? tx.category.join(' ') : String(tx.category || '')
  return `${tx.name || ''} ${tx.merchant_name || ''} ${plaid}`.toLowerCase()
}

function isP2P(tx: AnalysisEvidenceTransaction): boolean {
  const text = searchText(tx)
  return P2P_KEYWORDS.some((keyword) => text.includes(keyword))
}

function rollup(
  rows: Array<{ label: string; amount: number }>,
  total: number,
  limit: number
): AnalysisMerchantRollup[] {
  const map = new Map<string, { total: number; count: number }>()
  for (const row of rows) {
    const current = map.get(row.label) || { total: 0, count: 0 }
    current.total += row.amount
    current.count += 1
    map.set(row.label, current)
  }
  return [...map.entries()]
    .map(([label, value]) => ({
      label,
      total: value.total,
      count: value.count,
      share: total > 0 ? value.total / total : 0,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, limit)
}

function matchesKeywords(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) => text.includes(keyword.toLowerCase()))
}

function sourceAmount(tx: AnalysisEvidenceTransaction): number {
  if (tx.source_amount != null && Number.isFinite(Number(tx.source_amount))) {
    return Number(tx.source_amount)
  }
  return Number(tx.amount)
}

function classifyForAnalysis(
  tx: AnalysisEvidenceTransaction,
  rules: TransactionRuleForActuals[]
): 'income' | 'expense' | 'transfer' {
  if (
    tx.type_override === 'income' ||
    tx.type_override === 'expense' ||
    tx.type_override === 'transfer'
  ) {
    return tx.type_override
  }

  const text = searchText(tx)
  const matchingRule = rules.find(
    (rule) => rule.is_active !== false && text.includes((rule.keyword || '').toLowerCase().trim())
  )
  if (matchingRule) return matchingRule.transaction_type

  return classifyTransactionForContext({
    id: tx.id,
    date: tx.date,
    amount: sourceAmount(tx),
    name: tx.name || undefined,
    merchant_name: tx.merchant_name || undefined,
    category: tx.category ?? undefined,
    type_override: tx.type_override ?? null,
    amount_override: tx.amount_override ?? null,
  }).kind
}

function emptyWasteArea(name: string): AnalysisWasteArea {
  return { name, total: 0, transaction_count: 0, sample_merchants: [] }
}

export function buildBudgetAnalysisEvidence(input: {
  transactions: AnalysisEvidenceTransaction[]
  rules: TransactionRuleForActuals[]
  startDate: string
  endDate: string
  expectedExpenseCategories?: string[]
  appSubscriptions?: string[]
}): BudgetAnalysisEvidence {
  const { transactions, rules, startDate, endDate } = input
  const expectedExpenseCategories = (input.expectedExpenseCategories || []).map((c) =>
    c.toLowerCase()
  )
  const appSubscriptions = (input.appSubscriptions || []).map((app) => app.toLowerCase())

  const classified = transactions.map((tx) => {
    const kind = classifyForAnalysis(tx, rules)
    const amount = ledgerDisplayAmount(sourceAmount(tx), tx.amount_override ?? null)
    return { tx, kind, amount, label: transactionLabel(tx), category: categoryLabel(tx) }
  })

  let incomeTotal = 0
  let expenseTotal = 0
  let transferTotal = 0
  let incomeCount = 0
  let expenseCount = 0
  let transferCount = 0
  for (const row of classified) {
    if (row.kind === 'income') {
      incomeTotal += row.amount
      incomeCount += 1
    } else if (row.kind === 'expense') {
      expenseTotal += row.amount
      expenseCount += 1
    } else {
      transferTotal += row.amount
      transferCount += 1
    }
  }
  const netProfit = incomeTotal - expenseTotal
  const periodDays = inclusivePeriodDays(startDate, endDate)
  const monthFactor = 30 / periodDays
  const monthlyIncomeRunRate = incomeTotal * monthFactor
  const monthlyExpenseRunRate = expenseTotal * monthFactor
  const monthlyNetRunRate = netProfit * monthFactor
  const profitMarginPct = incomeTotal > 0 ? (netProfit / incomeTotal) * 100 : null

  const expenses = classified.filter((row) => row.kind === 'expense')
  const income = classified.filter((row) => row.kind === 'income')

  const topExpenseMerchants = rollup(
    expenses.map((row) => ({ label: row.label, amount: row.amount })),
    expenseTotal,
    15
  )
  const topIncomeSources = rollup(
    income.map((row) => ({ label: row.label, amount: row.amount })),
    incomeTotal,
    10
  )
  const recurringExpenses = topExpenseMerchants
    .filter((row) => row.count >= 3)
    .slice(0, 10)
    .map((row) => ({ ...row, avg: row.count > 0 ? row.total / row.count : 0 }))

  const categoryTotals = new Map<string, number>()
  for (const row of expenses) {
    categoryTotals.set(row.category, (categoryTotals.get(row.category) || 0) + row.amount)
  }
  const topCategories = [...categoryTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, amount]) => ({ name, amount }))

  const top5ExpenseShare = topExpenseMerchants.slice(0, 5).reduce((sum, row) => sum + row.share, 0)
  const largestMerchant = topExpenseMerchants[0] || null

  const largestExpenses = expenses
    .slice()
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 12)
    .map((row) => ({
      date: row.tx.date,
      name: row.label,
      amount: row.amount,
      category: row.category,
      kind: row.kind,
    }))
  const largestIncome = income
    .slice()
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 10)
    .map((row) => ({
      date: row.tx.date,
      name: row.label,
      amount: row.amount,
      category: row.category,
      kind: row.kind,
    }))

  const p2pRows = classified.filter((row) => isP2P(row.tx))
  const incomingP2P = p2pRows.filter((row) => row.kind === 'income')
  const outgoingP2P = p2pRows.filter((row) => row.kind === 'expense')

  const wasteBuckets = {
    frequentlyEatingOut: emptyWasteArea('Frequently Eating Out'),
    impulseOnlineBuying: emptyWasteArea('Impulse / Online Buying'),
    unusedMembershipsSubscriptions: emptyWasteArea('Memberships & Subscriptions'),
    convenienceFoodsDrinks: emptyWasteArea('Convenience Foods & Drinks'),
    grocery: emptyWasteArea('Groceries'),
  }

  for (const row of expenses) {
    const text = searchText(row.tx)
    if (matchesKeywords(text, WASTE_KEYWORDS.frequentlyEatingOut)) {
      wasteBuckets.frequentlyEatingOut.total += row.amount
      wasteBuckets.frequentlyEatingOut.transaction_count += 1
      wasteBuckets.frequentlyEatingOut.sample_merchants.push(row.label)
      continue
    }
    if (matchesKeywords(text, WASTE_KEYWORDS.convenienceFoodsDrinks)) {
      wasteBuckets.convenienceFoodsDrinks.total += row.amount
      wasteBuckets.convenienceFoodsDrinks.transaction_count += 1
      wasteBuckets.convenienceFoodsDrinks.sample_merchants.push(row.label)
      continue
    }
    if (matchesKeywords(text, WASTE_KEYWORDS.unusedMembershipsSubscriptions)) {
      wasteBuckets.unusedMembershipsSubscriptions.total += row.amount
      wasteBuckets.unusedMembershipsSubscriptions.transaction_count += 1
      wasteBuckets.unusedMembershipsSubscriptions.sample_merchants.push(row.label)
      continue
    }
    if (matchesKeywords(text, WASTE_KEYWORDS.impulseOnlineBuying)) {
      wasteBuckets.impulseOnlineBuying.total += row.amount
      wasteBuckets.impulseOnlineBuying.transaction_count += 1
      wasteBuckets.impulseOnlineBuying.sample_merchants.push(row.label)
      continue
    }
    if (matchesKeywords(text, WASTE_KEYWORDS.grocery)) {
      wasteBuckets.grocery.total += row.amount
      wasteBuckets.grocery.transaction_count += 1
      wasteBuckets.grocery.sample_merchants.push(row.label)
    }
  }

  const estimatedFoodWaste = wasteBuckets.grocery.total * 0.25
  const trimSamples = (area: AnalysisWasteArea): AnalysisWasteArea => ({
    ...area,
    sample_merchants: [...new Set(area.sample_merchants)].slice(0, 6),
  })

  const subscriptionRows = expenses.filter((row) => {
    const text = searchText(row.tx)
    const fromApps = appSubscriptions.some((app) => app && text.includes(app))
    return fromApps || matchesKeywords(text, SUBSCRIPTION_KEYWORDS)
  })
  const subscriptions = subscriptionRows.slice(0, 20).map((row) => ({
    date: row.tx.date,
    name: row.label,
    amount: row.amount,
    category: row.category,
    kind: row.kind,
  }))
  const subscriptionTotal = subscriptionRows.reduce((sum, row) => sum + row.amount, 0)
  const missingSubscriptions = subscriptionRows
    .filter((row) => {
      const name = row.label.toLowerCase()
      return !expectedExpenseCategories.some(
        (category) => name.includes(category) || category.includes(name.split(' ')[0] || '')
      )
    })
    .slice(0, 12)
    .map((row) => ({ name: row.label, amount: row.amount, date: row.tx.date }))

  return {
    periodDays,
    incomeTotal,
    expenseTotal,
    transferTotal,
    netProfit,
    incomeCount,
    expenseCount,
    transferCount,
    transactionCount: transactions.length,
    monthlyIncomeRunRate,
    monthlyExpenseRunRate,
    monthlyNetRunRate,
    profitMarginPct,
    topExpenseMerchants,
    topIncomeSources,
    recurringExpenses,
    largestExpenses,
    largestIncome,
    topCategories,
    concentration: {
      top5ExpenseShare,
      largestMerchant: largestMerchant?.label ?? null,
      largestMerchantShare: largestMerchant?.share ?? 0,
    },
    p2p: {
      incomingTotal: incomingP2P.reduce((sum, row) => sum + row.amount, 0),
      outgoingTotal: outgoingP2P.reduce((sum, row) => sum + row.amount, 0),
      incomingCount: incomingP2P.length,
      outgoingCount: outgoingP2P.length,
      incomingSamples: incomingP2P.slice(0, 6).map((row) => ({
        date: row.tx.date,
        name: row.label,
        amount: row.amount,
        kind: row.kind,
      })),
    },
    waste: {
      frequentlyEatingOut: trimSamples(wasteBuckets.frequentlyEatingOut),
      impulseOnlineBuying: trimSamples(wasteBuckets.impulseOnlineBuying),
      unusedMembershipsSubscriptions: trimSamples(wasteBuckets.unusedMembershipsSubscriptions),
      convenienceFoodsDrinks: trimSamples(wasteBuckets.convenienceFoodsDrinks),
      foodWaste: {
        ...trimSamples(wasteBuckets.grocery),
        name: 'Food Waste (Estimated)',
        grocery_spending: wasteBuckets.grocery.total,
        estimated_waste: estimatedFoodWaste,
        total: estimatedFoodWaste,
      },
      totalWasteSpending:
        wasteBuckets.frequentlyEatingOut.total +
        wasteBuckets.impulseOnlineBuying.total +
        wasteBuckets.unusedMembershipsSubscriptions.total +
        wasteBuckets.convenienceFoodsDrinks.total +
        estimatedFoodWaste,
    },
    subscriptions,
    missingSubscriptions,
    subscriptionTotal,
  }
}

export function formatAnalysisEvidenceForPrompt(evidence: BudgetAnalysisEvidence): string {
  const margin =
    evidence.profitMarginPct == null
      ? 'n/a (no classified income)'
      : `${evidence.profitMarginPct.toFixed(1)}%`

  return `
=== LEDGER EVIDENCE (classified from transactions; do not invert signs) ===
Period length: ${evidence.periodDays} days
Classified cash in (income): ${money(evidence.incomeTotal)} across ${evidence.incomeCount} deposits
Classified cash out (expenses): ${money(evidence.expenseTotal)} across ${evidence.expenseCount} purchases
Transfers (excluded from profit): ${money(evidence.transferTotal)} across ${evidence.transferCount} moves
Net profit for the period (income − expenses): ${money(evidence.netProfit)}
Profit margin: ${margin}
Monthly run-rate (normalized to 30 days): income ${money(evidence.monthlyIncomeRunRate)}, expenses ${money(evidence.monthlyExpenseRunRate)}, net ${money(evidence.monthlyNetRunRate)}
Vendor concentration: top 5 merchants are ${(evidence.concentration.top5ExpenseShare * 100).toFixed(1)}% of expenses${
    evidence.concentration.largestMerchant
      ? `; largest is ${evidence.concentration.largestMerchant} (${(evidence.concentration.largestMerchantShare * 100).toFixed(1)}%)`
      : ''
  }

Top income sources:
${
  evidence.topIncomeSources
    .map(
      (row) =>
        `- ${row.label}: ${money(row.total)} (${row.count} deposits, ${(row.share * 100).toFixed(1)}% of income)`
    )
    .join('\n') || '- None classified as income'
}

Top expense merchants:
${
  evidence.topExpenseMerchants
    .map(
      (row) =>
        `- ${row.label}: ${money(row.total)} (${row.count} charges, ${(row.share * 100).toFixed(1)}% of expenses)`
    )
    .join('\n') || '- None classified as expenses'
}

Recurring expense merchants (3+ charges in period):
${
  evidence.recurringExpenses
    .map(
      (row) =>
        `- ${row.label}: ${money(row.total)} over ${row.count} charges, avg ${money(row.avg)}`
    )
    .join('\n') || '- No recurring merchants detected'
}

Largest income lines:
${
  evidence.largestIncome
    .map(
      (row) =>
        `- ${row.date} ${row.name} ${money(row.amount)}${row.category ? ` [${row.category}]` : ''}`
    )
    .join('\n') || '- None'
}

Largest expense lines:
${
  evidence.largestExpenses
    .map(
      (row) =>
        `- ${row.date} ${row.name} ${money(row.amount)}${row.category ? ` [${row.category}]` : ''}`
    )
    .join('\n') || '- None'
}

P2P rails (Venmo / PayPal / Zelle), classified by income vs expense:
- Incoming (possible revenue or reimbursements): ${money(evidence.p2p.incomingTotal)} across ${evidence.p2p.incomingCount} transfers
- Outgoing: ${money(evidence.p2p.outgoingTotal)} across ${evidence.p2p.outgoingCount} transfers
- Incoming samples: ${
    evidence.p2p.incomingSamples
      .map((row) => `${row.date} ${row.name} ${money(row.amount)}`)
      .join('; ') || 'None'
  }

Discretionary leak (expenses only — never income):
- Dining out: ${money(evidence.waste.frequentlyEatingOut.total)} / ${evidence.waste.frequentlyEatingOut.transaction_count} tx (${evidence.waste.frequentlyEatingOut.sample_merchants.join(', ') || 'none'})
- Impulse / online: ${money(evidence.waste.impulseOnlineBuying.total)} / ${evidence.waste.impulseOnlineBuying.transaction_count} tx
- Memberships / subscriptions: ${money(evidence.waste.unusedMembershipsSubscriptions.total)} / ${evidence.waste.unusedMembershipsSubscriptions.transaction_count} tx
- Convenience food: ${money(evidence.waste.convenienceFoodsDrinks.total)} / ${evidence.waste.convenienceFoodsDrinks.transaction_count} tx
- Grocery spend ${money(evidence.waste.foodWaste.grocery_spending)}; estimated food waste ${money(evidence.waste.foodWaste.estimated_waste)} (25% planning assumption)
- Combined leak estimate: ${money(evidence.waste.totalWasteSpending)}

Subscription / software charges: ${money(evidence.subscriptionTotal)}
Unmatched to expected expenses: ${
    evidence.missingSubscriptions.length > 0
      ? evidence.missingSubscriptions
          .map((row) => `${row.name} ${money(row.amount)} on ${row.date}`)
          .join('; ')
      : 'None identified'
  }
`.trim()
}
