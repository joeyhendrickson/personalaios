import type { CashFlowRange, CashFlowTransaction } from './weekly-cash-flow'

/** Reuse the ledger API's exclusions/overrides and advance by raw rows, not visible rows. */
export async function loadCashFlowLedger<T extends CashFlowTransaction = CashFlowTransaction>(
  range: CashFlowRange,
  signal?: AbortSignal,
  request = fetch
): Promise<T[]> {
  const rows = new Map<string, T>()
  let offset = 0
  for (;;) {
    // Keep transaction ID batches below PostgREST URL limits for exclusion and override queries.
    const query = new URLSearchParams({
      start_date: range.start,
      end_date: range.end,
      cash_flow: '1',
      limit: '150',
      offset: String(offset),
    })
    const res = await request(`/api/budget/transactions?${query}`, { cache: 'no-store', signal })
    if (!res.ok) throw new Error('Ledger could not be loaded')
    const page = await res.json()
    if (!Array.isArray(page.transactions) || typeof page.pagination?.has_more !== 'boolean') {
      throw new Error('Incomplete ledger response')
    }
    for (const tx of page.transactions as T[]) {
      if (!rows.has(tx.id)) rows.set(tx.id, tx)
    }
    if (!page.pagination.has_more) return [...rows.values()]
    const next = page.pagination.next_offset
    if (!Number.isSafeInteger(next) || next <= offset)
      throw new Error('Incomplete ledger pagination')
    offset = next
  }
}
