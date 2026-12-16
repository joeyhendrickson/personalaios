import { collapseLedgerDuplicates, type LedgerDuplicateRow } from './collapse-ledger-duplicates'
import { ledgerTransactionMagnitude } from './ledger-period-summary'
import {
  resolveBudgetTransactionKind,
  type BudgetTransactionForActuals,
  type TransactionRuleForActuals,
} from './match-expected-category-actuals'

export type CashFlowRange = { start: string; end: string }
type CashFlowKind = 'income' | 'expense'
export type CashFlowPeriods = { current: CashFlowRange; previous: CashFlowRange }
export type CashFlowTransaction = BudgetTransactionForActuals &
  LedgerDuplicateRow & { iso_currency_code?: string | null; account_currency_code?: string | null }

export type CashFlowChange = {
  key: string
  label: string
  kind: CashFlowKind
  currentCents: number
  previousCents: number
  netImpactCents: number
  currentIds: string[]
  previousIds: string[]
}

const DAY_MS = 86_400_000
const rangeFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

/** Match the user's calendar day, then do UTC date arithmetic to avoid DST and month/year rollover. */
export function completedCashFlowWeeks(today = new Date()): CashFlowPeriods {
  const day = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
  const monday = day.getTime() - ((day.getUTCDay() + 6) % 7) * DAY_MS
  const date = (offset: number) => new Date(monday + offset * DAY_MS).toISOString().slice(0, 10)
  return {
    current: { start: date(-7), end: date(-1) },
    previous: { start: date(-14), end: date(-8) },
  }
}

export function formatCashFlowRange({ start, end }: CashFlowRange): string {
  return rangeFormatter.formatRange(new Date(start), new Date(end))
}

function isInRange(tx: CashFlowTransaction, range: CashFlowRange): boolean {
  return tx.date >= range.start && tx.date <= range.end
}

/** Use the same visible rows, kinds and amount overrides as the ledger, with pending rows omitted. */
export function compareWeeklyCashFlow(
  transactions: CashFlowTransaction[],
  rules: TransactionRuleForActuals[],
  periods: CashFlowPeriods
) {
  const groups = new Map<string, CashFlowChange>()
  let omittedCurrencyCount = 0

  function collect(side: 'current' | 'previous'): number {
    // Collapse each window separately to match the rows shown when opening that week in Transactions.
    const rows = collapseLedgerDuplicates(transactions.filter((tx) => isInRange(tx, periods[side])))
    let postedCount = 0
    for (const tx of rows) {
      if (tx.pending) continue
      // Older syncs may leave the transaction currency at its schema default. Respect the
      // account's currency as well, so those rows aren't silently treated as US dollars.
      if (
        (tx.iso_currency_code != null && tx.iso_currency_code !== 'USD') ||
        (tx.account_currency_code != null && tx.account_currency_code !== 'USD') ||
        (tx.iso_currency_code !== 'USD' && tx.account_currency_code !== 'USD')
      ) {
        omittedCurrencyCount++
        continue
      }

      postedCount++
      const kind = resolveBudgetTransactionKind(tx, rules)
      if (kind === 'transfer') continue
      const cents = Math.round(ledgerTransactionMagnitude(tx) * 100)
      if (cents === 0) continue

      const label = (
        tx.merchant_name?.trim() ||
        tx.name?.trim() ||
        'Unlabeled transactions'
      ).replace(/\s+/g, ' ')
      const key = `${kind}:${label.toLowerCase()}`
      const group = groups.get(key) ?? {
        key,
        label,
        kind,
        currentCents: 0,
        previousCents: 0,
        netImpactCents: 0,
        currentIds: [],
        previousIds: [],
      }
      if (side === 'current') {
        group.currentCents += cents
        group.currentIds.push(tx.id)
      } else {
        group.previousCents += cents
        group.previousIds.push(tx.id)
      }
      groups.set(key, group)
    }
    return postedCount
  }

  const currentPostedCount = collect('current')
  const previousPostedCount = collect('previous')
  const hasBothWeeks = currentPostedCount > 0 && previousPostedCount > 0
  const changes = hasBothWeeks
    ? [...groups.values()]
        .map((group) => ({
          ...group,
          netImpactCents:
            (group.currentCents - group.previousCents) * (group.kind === 'income' ? 1 : -1),
        }))
        .filter((group) => group.netImpactCents !== 0)
        .sort(
          (a, b) =>
            Math.abs(b.netImpactCents) - Math.abs(a.netImpactCents) || a.key.localeCompare(b.key)
        )
        .slice(0, 3)
    : []

  return { changes, hasBothWeeks, currentPostedCount, previousPostedCount, omittedCurrencyCount }
}
