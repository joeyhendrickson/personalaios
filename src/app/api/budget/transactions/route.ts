import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { ledgerDisplayAmount } from '@/lib/budget/ledger-display'

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const startDate = searchParams.get('start_date')
    const endDate = searchParams.get('end_date')
    const accountId = searchParams.get('account_id')
    const category = searchParams.get('category')
    const forCashFlow = searchParams.get('cash_flow') === '1'
    const limit = parseInt(searchParams.get('limit') || '100')
    const offset = parseInt(searchParams.get('offset') || '0')

    // First, get all bank account IDs for this user's connections
    const { data: userConnections, error: connectionsError } = await supabase
      .from('bank_connections')
      .select('id, status')
      .eq('user_id', user.id)

    if (connectionsError) {
      console.error('Error fetching bank connections:', connectionsError)
      return NextResponse.json({ error: 'Failed to fetch bank connections' }, { status: 500 })
    }

    if (!userConnections || userConnections.length === 0) {
      return NextResponse.json({
        success: true,
        transactions: [],
        pagination: {
          total: 0,
          limit,
          offset,
          next_offset: offset,
          has_more: false,
        },
      })
    }

    const activeConnections = userConnections.filter((connection) => connection.status === 'active')
    const connectionsForLedger = activeConnections.length > 0 ? activeConnections : userConnections
    const connectionIds = connectionsForLedger.map((c) => c.id)

    // Get bank account IDs for these connections
    const { data: bankAccounts, error: accountsError } = await supabase
      .from('bank_accounts')
      .select('id, name, official_name, type, subtype, mask, bank_connection_id, iso_currency_code')
      .in('bank_connection_id', connectionIds)

    if (accountsError) {
      console.error('Error fetching bank accounts:', accountsError)
      return NextResponse.json({ error: 'Failed to fetch bank accounts' }, { status: 500 })
    }

    if (!bankAccounts || bankAccounts.length === 0) {
      return NextResponse.json({
        success: true,
        transactions: [],
        pagination: {
          total: 0,
          limit,
          offset,
          next_offset: offset,
          has_more: false,
        },
      })
    }

    const bankAccountIds = bankAccounts.map((a) => a.id)

    // Build transaction query with date filters
    let query = supabase.from('transactions').select('*').in('bank_account_id', bankAccountIds)

    // Apply date filters (must be applied before ordering and range)
    if (startDate) {
      query = query.gte('date', startDate)
    }
    if (endDate) {
      query = query.lte('date', endDate)
    }
    if (accountId) {
      query = query.eq('bank_account_id', accountId)
    }
    if (category) {
      query = query.contains('category', [category])
    }

    // Order by date descending (newest first), then id for stable pages
    query = query.order('date', { ascending: false }).order('id', { ascending: false })

    // Apply range for pagination (Supabase requires this)
    query = query.range(offset, offset + limit - 1)

    const { data: transactions, error: transactionsError } = await query

    if (transactionsError) {
      console.error('Error fetching transactions:', transactionsError)
      console.error('Query parameters:', {
        startDate,
        endDate,
        limit,
        offset,
        bankAccountIds: bankAccountIds.length,
      })
      return NextResponse.json(
        {
          error: 'Failed to fetch transactions',
          details: transactionsError.message,
          code: transactionsError.code,
        },
        { status: 500 }
      )
    }

    // Debug: Log what we got
    console.log(
      `Fetched ${transactions?.length || 0} transactions for date range ${startDate} to ${endDate}`
    )

    // Get total count for pagination
    let countQuery = supabase
      .from('transactions')
      .select('id', { count: 'exact', head: true })
      .in('bank_account_id', bankAccountIds)

    if (startDate) {
      countQuery = countQuery.gte('date', startDate)
    }
    if (endDate) {
      countQuery = countQuery.lte('date', endDate)
    }
    if (accountId) {
      countQuery = countQuery.eq('bank_account_id', accountId)
    }
    if (category) {
      countQuery = countQuery.contains('category', [category])
    }

    const { count, error: countError } = await countQuery

    if (countError) {
      console.error('Error counting transactions:', countError)
      console.error('Count query parameters:', {
        startDate,
        endDate,
        bankAccountIds: bankAccountIds.length,
      })
    }

    console.log(`Total count for date range ${startDate} to ${endDate}: ${count ?? 'null'}`)

    // Pagination must advance by RAW rows fetched from DB, not visible rows after exclusions.
    // Otherwise the client skips pages (e.g. 1000 DB rows → 400 visible → wrong offset).
    const dbRowCount = transactions?.length ?? 0
    const next_offset = offset + dbRowCount
    // Do not use Supabase `count` to set has_more: it can be wrong/capped, which stops after e.g.
    // two full pages (1000 + 401) while thousands of rows remain — users see a false ~1401 cap.
    // Same pattern as Plaid: continue until a short page (or zero).
    let has_more = false
    if (dbRowCount === 0) {
      has_more = false
    } else if (dbRowCount < limit) {
      has_more = false
    } else {
      has_more = true
    }

    const transactionIds = (transactions || []).map((t) => t.id)

    // Fetch excluded transaction IDs (user has chosen to hide these, e.g. duplicates)
    let excludedIds = new Set<string>()
    if (transactionIds.length > 0) {
      const { data: exclusions, error: exclusionsError } = await supabase
        .from('transaction_exclusions')
        .select('transaction_id')
        .eq('user_id', user.id)
        .in('transaction_id', transactionIds)
      if (!exclusionsError) {
        excludedIds = new Set((exclusions || []).map((e) => e.transaction_id))
      } else if (forCashFlow) {
        console.error('Error fetching cash-flow transaction exclusions:', exclusionsError)
        return NextResponse.json({ error: 'Failed to fetch ledger exclusions' }, { status: 500 })
      } else if (
        exclusionsError.code === '42P01' ||
        exclusionsError.message?.includes('transaction_exclusions')
      ) {
        console.warn(
          'transaction_exclusions table missing; run migration 077 in Supabase SQL Editor'
        )
      }
    }

    // Filter out excluded transactions
    const visibleTransactions = (transactions || []).filter((t) => !excludedIds.has(t.id))

    // Fetch type overrides and flags for visible transactions
    const visibleIds = visibleTransactions.map((t) => t.id)
    let overridesMap: Record<
      string,
      { type_override: 'income' | 'expense' | 'transfer' | null; amount_override: number | null }
    > = {}
    let flaggedIds = new Set<string>()
    if (visibleIds.length > 0) {
      const overridesRes = await supabase
        .from('transaction_type_overrides')
        .select('transaction_id, type_override, amount_override')
        .eq('user_id', user.id)
        .in('transaction_id', visibleIds)
      if (forCashFlow && overridesRes.error) {
        console.error('Error fetching cash-flow transaction overrides:', overridesRes.error)
        return NextResponse.json({ error: 'Failed to fetch ledger overrides' }, { status: 500 })
      }
      overridesMap = (overridesRes.data || []).reduce(
        (acc, row) => {
          acc[row.transaction_id] = {
            type_override: (row.type_override as 'income' | 'expense' | 'transfer') ?? null,
            amount_override: row.amount_override != null ? Number(row.amount_override) : null,
          }
          return acc
        },
        {} as Record<
          string,
          {
            type_override: 'income' | 'expense' | 'transfer' | null
            amount_override: number | null
          }
        >
      )
      const flagsRes = await supabase
        .from('transaction_flags')
        .select('transaction_id')
        .eq('user_id', user.id)
        .eq('status', 'pending')
        .in('transaction_id', visibleIds)
      if (!flagsRes.error) {
        flaggedIds = new Set((flagsRes.data || []).map((f) => f.transaction_id))
      }
    }

    // Enrich visible transactions with bank account info, type override, and flag status
    const enrichedTransactions = visibleTransactions.map((transaction) => {
      const account = bankAccounts.find((a) => a.id === transaction.bank_account_id)
      const override = overridesMap[transaction.id]
      const sourceAmount = Number(transaction.amount)
      const amountOverride = override?.amount_override ?? null
      const ledgerAmount = ledgerDisplayAmount(sourceAmount, amountOverride)
      return {
        ...transaction,
        ...(forCashFlow ? { account_currency_code: account?.iso_currency_code ?? null } : {}),
        source_amount: sourceAmount,
        amount: ledgerAmount,
        ledger_amount: ledgerAmount,
        amount_override: amountOverride,
        type_override: override?.type_override ?? null,
        is_flagged: flaggedIds.has(transaction.id),
        bank_accounts: account
          ? {
              id: account.id,
              name: account.name,
              official_name: account.official_name ?? null,
              type: account.type,
              subtype: account.subtype ?? null,
              mask: account.mask ?? null,
            }
          : null,
      }
    })

    return NextResponse.json({
      success: true,
      transactions: enrichedTransactions,
      pagination: {
        total: count ?? null,
        limit,
        offset,
        next_offset,
        has_more,
      },
    })
  } catch (error) {
    console.error('Error in GET /api/budget/transactions:', error)
    return NextResponse.json(
      {
        error: 'Failed to fetch transactions',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
