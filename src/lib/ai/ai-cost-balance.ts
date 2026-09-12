import type { SupabaseClient } from '@supabase/supabase-js'
import { applyAiCostUserDisplayMarkup, roundUsd } from '@/lib/ai/ai-cost-display'
import { buildAiUsageResponse } from '@/lib/ai/usage-fetch'

export type AiCostPaymentRow = {
  id: string
  paypal_order_id: string
  amount: number
  currency: string
  status: string
  created_at: string
  updated_at: string
}

export async function fetchUserAiCostPayments(
  client: SupabaseClient,
  userId: string
): Promise<AiCostPaymentRow[]> {
  const { data, error } = await client
    .from('payments')
    .select('id, paypal_order_id, amount, currency, status, created_at, updated_at')
    .eq('user_id', userId)
    .eq('plan_type', 'ai_cost')
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) throw new Error(error.message)

  return (data || []).map((row) => ({
    ...row,
    amount: roundUsd(Number(row.amount) || 0),
  }))
}

export function sumCompletedAiCostPayments(payments: AiCostPaymentRow[]): number {
  return roundUsd(
    payments
      .filter((payment) => payment.status === 'completed')
      .reduce((sum, payment) => sum + payment.amount, 0)
  )
}

export async function getUserAiCostBalance(client: SupabaseClient, userId: string) {
  const [{ summary }, payments] = await Promise.all([
    buildAiUsageResponse(
      client,
      {},
      {
        enforceUserId: userId,
        limit: 1,
        offset: 0,
        includePerUser: false,
      }
    ),
    fetchUserAiCostPayments(client, userId),
  ])

  // Estimated token USD × 4, minus completed AI-cost payments.
  const estimatedTotalUsd = applyAiCostUserDisplayMarkup(summary.totalCostUsd) ?? 0
  const paidTotalUsd = sumCompletedAiCostPayments(payments)
  const amountDueUsd = roundUsd(Math.max(0, estimatedTotalUsd - paidTotalUsd))

  return {
    estimatedTotalUsd,
    paidTotalUsd,
    amountDueUsd,
    payments,
  }
}
