import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabaseAdmin'
import { applyAiCostUserDisplayMarkup } from '@/lib/ai/ai-cost-display'
import { getUserAiCostBalance } from '@/lib/ai/ai-cost-balance'
import { buildAiUsageResponse, parseUsageFilters } from '@/lib/ai/usage-fetch'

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

    const sp = request.nextUrl.searchParams
    const filters = parseUsageFilters(sp)
    filters.userId = null

    const limit = Math.min(Math.max(parseInt(sp.get('limit') || '50', 10) || 50, 1), 200)
    const offset = Math.max(parseInt(sp.get('offset') || '0', 10) || 0, 0)

    const admin = createAdminClient()
    const [{ logs, count, summary }, balance] = await Promise.all([
      buildAiUsageResponse(supabase, filters, {
        enforceUserId: user.id,
        limit,
        offset,
        includePerUser: false,
        priceTokensAsSol: true,
      }),
      getUserAiCostBalance(admin, user.id),
    ])

    const userSummary = {
      ...summary,
      totalCostUsd: applyAiCostUserDisplayMarkup(summary.totalCostUsd) ?? 0,
      cacheSavingsEstimateUsd: applyAiCostUserDisplayMarkup(summary.cacheSavingsEstimateUsd),
      mostExpensiveModuleCostUsd: applyAiCostUserDisplayMarkup(summary.mostExpensiveModuleCostUsd),
    }

    const userLogs = logs.map((log) => ({
      ...log,
      estimated_cost_usd: applyAiCostUserDisplayMarkup(log.estimated_cost_usd),
    }))

    return NextResponse.json({
      logs: userLogs,
      summary: userSummary,
      count,
      balance: {
        estimatedTotalUsd: balance.estimatedTotalUsd,
        paidTotalUsd: balance.paidTotalUsd,
        amountDueUsd: balance.amountDueUsd,
      },
      payments: balance.payments,
    })
  } catch (e) {
    console.error('[ai-usage/my]', e)
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to load AI usage' },
      { status: 500 }
    )
  }
}
