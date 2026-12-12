import type { SupabaseClient } from '@supabase/supabase-js'
import { computeAccountTotals } from '@/lib/dashboard/glance'
import type { BankAccountRow, ManualAccountRow } from '@/lib/budget/net-worth-series'
import type { NetWorthPoint } from '@/lib/budget/net-worth-series'
import { mergeNetWorthWithSnapshots } from '@/lib/budget/merge-net-worth-series'

export { mergeNetWorthWithSnapshots }

export async function loadBankAndManualForNetWorth(
  supabase: SupabaseClient,
  userId: string
): Promise<{
  bankAccounts: BankAccountRow[]
  manualAccounts: ManualAccountRow[]
}> {
  const { data: connections } = await supabase
    .from('bank_connections')
    .select('id')
    .eq('user_id', userId)

  const connectionIds = (connections || []).map((c) => c.id)
  let bankAccounts: BankAccountRow[] = []

  if (connectionIds.length > 0) {
    const { data: accounts } = await supabase
      .from('bank_accounts')
      .select('id, type, subtype, current_balance')
      .in('bank_connection_id', connectionIds)
    bankAccounts = (accounts || []).map((a) => ({
      id: a.id,
      type: a.type,
      subtype: a.subtype,
      current_balance: a.current_balance,
    }))
  }

  const { data: manualAccounts } = await supabase
    .from('manual_accounts')
    .select('account_type, amount')
    .eq('user_id', userId)

  return {
    bankAccounts,
    manualAccounts: (manualAccounts || []).map((m) => ({
      account_type: m.account_type,
      amount: Number(m.amount) || 0,
    })),
  }
}

export function computeNetWorthUsd(
  bankAccounts: BankAccountRow[],
  manualAccounts: ManualAccountRow[]
): number | null {
  return computeAccountTotals(bankAccounts, manualAccounts).netWorth
}

export async function recordNetWorthSnapshot(
  supabase: SupabaseClient,
  userId: string,
  source: string
): Promise<number | null> {
  const { bankAccounts, manualAccounts } = await loadBankAndManualForNetWorth(supabase, userId)
  const netWorth = computeNetWorthUsd(bankAccounts, manualAccounts)
  if (netWorth == null) return null

  const snapshot_date = new Date().toISOString().slice(0, 10)
  const { error } = await supabase.from('budget_net_worth_snapshots').upsert(
    {
      user_id: userId,
      snapshot_date,
      net_worth: netWorth,
      source: source.slice(0, 64),
    },
    { onConflict: 'user_id,snapshot_date' }
  )

  if (error) {
    console.warn('[net-worth-snapshot] upsert failed:', error.message)
    return netWorth
  }

  return netWorth
}

export async function loadNetWorthSnapshots(
  supabase: SupabaseClient,
  userId: string
): Promise<NetWorthPoint[]> {
  const { data, error } = await supabase
    .from('budget_net_worth_snapshots')
    .select('snapshot_date, net_worth')
    .eq('user_id', userId)
    .order('snapshot_date', { ascending: true })

  if (error) {
    console.warn('[net-worth-snapshot] load failed:', error.message)
    return []
  }

  return (data || []).map((row) => ({
    date: row.snapshot_date as string,
    netWorth: Math.round(Number(row.net_worth) || 0),
  }))
}
