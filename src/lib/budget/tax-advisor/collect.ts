import type { SupabaseClient } from '@supabase/supabase-js'
import { collapseLedgerDuplicates } from '@/lib/budget/collapse-ledger-duplicates'
import type { BudgetTransactionForActuals } from '@/lib/budget/match-expected-category-actuals'
import { taxYearBounds, yearProgress } from './quarter'
import { summarizeTaxLedger, type TaxLedgerTotals } from './classify'
import type { TaxAdvisorSettings } from './types'

const PAGE_SIZE = 1000

export async function fetchTaxYearTransactions(
  supabase: SupabaseClient,
  userId: string,
  year: number
): Promise<BudgetTransactionForActuals[]> {
  const { start, end } = taxYearBounds(year)
  const { data: connections } = await supabase
    .from('bank_connections')
    .select('id, status')
    .eq('user_id', userId)

  const active = (connections || []).filter((row) => row.status === 'active')
  const connectionIds = (active.length > 0 ? active : connections || []).map((row) => row.id)
  if (connectionIds.length === 0) return []

  const { data: accounts } = await supabase
    .from('bank_accounts')
    .select('id, name, type, official_name, subtype')
    .in('bank_connection_id', connectionIds)
  const accountIds = (accounts || []).map((row) => row.id)
  if (accountIds.length === 0) return []

  const accountById = new Map((accounts || []).map((row) => [row.id, row]))
  const collected: any[] = []
  let offset = 0
  while (true) {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .in('bank_account_id', accountIds)
      .gte('date', start)
      .lte('date', end)
      .order('date', { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1)
    if (error) throw new Error(error.message)
    const page = data || []
    collected.push(...page)
    if (page.length < PAGE_SIZE) break
    offset += PAGE_SIZE
    if (offset > 20000) break
  }

  const collapsed = collapseLedgerDuplicates(collected)
  const ids = collapsed.map((row: any) => row.id)
  const overrideMap = new Map<
    string,
    { type_override: 'income' | 'expense' | 'transfer' | null; amount_override: number | null }
  >()
  for (let i = 0; i < ids.length; i += 200) {
    const slice = ids.slice(i, i + 200)
    const { data } = await supabase
      .from('transaction_type_overrides')
      .select('transaction_id, type_override, amount_override')
      .eq('user_id', userId)
      .in('transaction_id', slice)
    for (const row of data || []) {
      overrideMap.set(row.transaction_id, {
        type_override: row.type_override ?? null,
        amount_override: row.amount_override ?? null,
      })
    }
  }

  return collapsed.map((row: any) => {
    const override = overrideMap.get(row.id)
    const account = accountById.get(row.bank_account_id)
    return {
      ...row,
      type_override: override?.type_override ?? null,
      amount_override: override?.amount_override ?? null,
      bank_accounts: account
        ? {
            name: account.name,
            type: account.type,
            official_name: account.official_name,
            subtype: account.subtype,
          }
        : row.bank_accounts,
    } as BudgetTransactionForActuals
  })
}

export function buildTaxYearSnapshot(
  settings: TaxAdvisorSettings,
  transactions: BudgetTransactionForActuals[],
  at = new Date()
): {
  progress: ReturnType<typeof yearProgress>
  ledger: TaxLedgerTotals
  transactionCount: number
} {
  return {
    progress: yearProgress(settings.profile.tax_year, at),
    ledger: summarizeTaxLedger(
      transactions,
      settings.rules,
      settings.activities,
      settings.planned_expenses
    ),
    transactionCount: transactions.length,
  }
}
