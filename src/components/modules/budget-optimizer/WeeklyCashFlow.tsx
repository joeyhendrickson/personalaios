'use client'

import { useEffect, useState } from 'react'
import { Activity } from 'lucide-react'
import { loadCashFlowLedger } from '@/lib/budget/load-cash-flow-ledger'
import type { TransactionRuleForActuals } from '@/lib/budget/match-expected-category-actuals'
import {
  compareWeeklyCashFlow,
  completedCashFlowWeeks,
  formatCashFlowRange,
  type CashFlowRange,
} from '@/lib/budget/weekly-cash-flow'

type Snapshot = {
  periods: ReturnType<typeof completedCashFlowWeeks>
  comparison: ReturnType<typeof compareWeeklyCashFlow>
  savedPeriods: { start_date: string; end_date: string }[]
}

export type CashFlowReview = {
  range: CashFlowRange
  filter?: { label: string; ids: string[] }
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const actionClass = 'text-sm font-medium underline underline-offset-2 hover:no-underline'

export function WeeklyCashFlow({
  onReview,
  onPlan,
}: {
  onReview: (review: CashFlowReview) => void
  onPlan: (kind: 'income' | 'expense') => void
}) {
  const [snapshot, setSnapshot] = useState<Snapshot | 'error' | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const periods = completedCashFlowWeeks()
    const options: RequestInit = { cache: 'no-store', signal }
    const rules = fetch('/api/budget/transaction-rules', options).then(async (res) => {
      if (!res.ok) throw new Error('Ledger rules could not be loaded')
      const { rules } = await res.json()
      if (!Array.isArray(rules)) throw new Error('Incomplete ledger rules response')
      return rules as TransactionRuleForActuals[]
    })
    const savedPeriods = fetch('/api/budget/verified-periods', options)
      .then(async (res) => (res.ok ? (await res.json()).periods : []))
      .then((rows) => (Array.isArray(rows) ? rows : []))
      .catch(() => [])

    void Promise.all([
      loadCashFlowLedger({ start: periods.previous.start, end: periods.current.end }, signal),
      rules,
      savedPeriods,
    ])
      .then(([rows, rules, savedPeriods]) => {
        if (!signal.aborted) {
          setSnapshot({
            periods,
            comparison: compareWeeklyCashFlow(rows, rules, periods),
            savedPeriods,
          })
        }
      })
      .catch(() => {
        if (!signal.aborted) {
          setSnapshot('error')
          controller.abort()
        }
      })
    return () => controller.abort()
  }, [attempt])

  return (
    <section
      aria-labelledby="weekly-cash-flow-heading"
      className="rounded-lg border border-blue-200 bg-white p-6 dark:border-blue-900/60 dark:bg-gray-950"
    >
      <h2
        id="weekly-cash-flow-heading"
        className="flex items-center gap-2 text-xl font-semibold text-gray-900 dark:text-gray-100"
      >
        <Activity className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
        What changed in cash flow?
      </h2>
      <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
        Biggest changes in income or spending across your last two completed weeks.
      </p>
      {snapshot === null ? (
        <p role="status" className="mt-4 text-sm text-gray-600 dark:text-gray-300">
          Loading weekly cash flow…
        </p>
      ) : snapshot === 'error' ? (
        <div className="mt-4 text-sm text-gray-700 dark:text-gray-200">
          <p role="status">Couldn’t load the ledger comparison.</p>
          <button
            type="button"
            className={`${actionClass} mt-2`}
            onClick={() => {
              setSnapshot(null)
              setAttempt((value) => value + 1)
            }}
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-700 dark:text-gray-200">
            {(['current', 'previous'] as const).map((side) => {
              const range = snapshot.periods[side]
              const saved = snapshot.savedPeriods.some(
                (period) => period.start_date === range.start && period.end_date === range.end
              )
              return (
                <p key={side}>
                  <span className="font-semibold">{side === 'current' ? 'Latest' : 'Prior'}:</span>{' '}
                  {formatCashFlowRange(range)}
                  {saved && <span className="text-xs"> · Saved for analysis</span>}
                </p>
              )
            })}
          </div>
          {!snapshot.comparison.hasBothWeeks ? (
            <div className="mt-4 text-sm text-gray-700 dark:text-gray-200">
              <p>
                No comparison yet. There are no posted USD transactions in{' '}
                {!snapshot.comparison.currentPostedCount && !snapshot.comparison.previousPostedCount
                  ? 'either week'
                  : !snapshot.comparison.currentPostedCount
                    ? 'the latest week'
                    : 'the prior week'}
                . Review or sync your ledger to check for missing history.
              </p>
              <div className="mt-2 flex flex-wrap gap-3">
                {!snapshot.comparison.currentPostedCount && (
                  <button
                    type="button"
                    className={actionClass}
                    onClick={() => onReview({ range: snapshot.periods.current })}
                  >
                    Review latest week
                  </button>
                )}
                {!snapshot.comparison.previousPostedCount && (
                  <button
                    type="button"
                    className={actionClass}
                    onClick={() => onReview({ range: snapshot.periods.previous })}
                  >
                    Review prior week
                  </button>
                )}
              </div>
            </div>
          ) : snapshot.comparison.changes.length === 0 ? (
            <p className="mt-4 text-sm text-gray-700 dark:text-gray-200">
              No income or spending changes in the posted USD transactions available for these
              weeks.
            </p>
          ) : (
            <ol className="mt-4 grid gap-3 lg:grid-cols-3">
              {snapshot.comparison.changes.map((change) => {
                const better = change.netImpactCents > 0
                const direction = change.currentCents > change.previousCents ? 'more' : 'less'
                return (
                  <li
                    key={change.key}
                    className="min-w-0 rounded-lg border border-gray-200 p-4 dark:border-gray-700"
                  >
                    <h3 className="break-words font-semibold text-gray-900 dark:text-gray-100">
                      {change.label}
                    </h3>
                    <p className="mt-1 text-sm text-gray-700 dark:text-gray-200">
                      {dollars.format(Math.abs(change.netImpactCents) / 100)} {direction}{' '}
                      {change.kind === 'income' ? 'income' : 'spending'}
                    </p>
                    <p
                      className={`text-xs ${
                        better
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-red-700 dark:text-red-300'
                      }`}
                    >
                      {better ? 'Improved' : 'Reduced'} cash flow
                    </p>
                    <p className="mt-2 text-xs text-gray-600 dark:text-gray-300">
                      Prior {dollars.format(change.previousCents / 100)} → Latest{' '}
                      {dollars.format(change.currentCents / 100)}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-x-3 gap-y-2 text-blue-800 dark:text-blue-300">
                      {(['current', 'previous'] as const).map((side) => {
                        const ids = side === 'current' ? change.currentIds : change.previousIds
                        const week = side === 'current' ? 'latest' : 'prior'
                        return ids.length ? (
                          <button
                            key={side}
                            type="button"
                            className={actionClass}
                            aria-label={`Review ${week} transactions for ${change.label} (${change.kind})`}
                            onClick={() =>
                              onReview({
                                range: snapshot.periods[side],
                                filter: { label: change.label, ids },
                              })
                            }
                          >
                            {side === 'current' ? 'Latest' : 'Prior'} transactions ({ids.length})
                          </button>
                        ) : null
                      })}
                      <button
                        type="button"
                        className={actionClass}
                        onClick={() => onPlan(change.kind)}
                      >
                        {change.kind === 'income' ? 'Plan income' : 'Plan spending'}
                      </button>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
          <p className="mt-4 text-xs text-gray-600 dark:text-gray-300">
            Based on posted USD transactions in your ledger, using current rules and corrections.
            Pending transactions and transfers don’t count. This doesn’t confirm full bank history.
            {snapshot.comparison.omittedCurrencyCount > 0 &&
              ' Transactions with non-USD or unknown currency were left out.'}
          </p>
        </>
      )}
    </section>
  )
}
