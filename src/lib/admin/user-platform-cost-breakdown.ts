import type { SupabaseClient } from '@supabase/supabase-js'
import { normalizeAiCostUsdForDisplay } from '@/lib/ai/format-ai-cost-usd'
import { fetchAiUsageSummaryRows, type AiUsageQueryFilters } from '@/lib/ai/usage-fetch'
import type { UsageLogRow } from '@/lib/ai/usage-summary'

export type UserPlatformCostRow = {
  userId: string
  name: string
  email: string
  totalCostUsd: number
  totalCalls: number
  totalTokens: number
  failedCalls: number
}

const UNATTRIBUTED_USER_ID = '__unattributed__'

function num(n: unknown): number {
  const x = Number(n)
  return Number.isFinite(x) ? x : 0
}

function aggregateByUser(rows: UsageLogRow[]) {
  const byUser: Record<
    string,
    { totalCostUsd: number; totalCalls: number; totalTokens: number; failedCalls: number }
  > = {}

  for (const row of rows) {
    const userId = row.user_id ? String(row.user_id) : UNATTRIBUTED_USER_ID
    if (!byUser[userId]) {
      byUser[userId] = { totalCostUsd: 0, totalCalls: 0, totalTokens: 0, failedCalls: 0 }
    }

    const bucket = byUser[userId]
    bucket.totalCostUsd += num(row.estimated_cost_usd)
    bucket.totalCalls += 1
    bucket.totalTokens +=
      row.total_tokens != null
        ? Math.floor(num(row.total_tokens))
        : Math.floor(num(row.input_tokens)) + Math.floor(num(row.output_tokens))
    if (String(row.status || '').toLowerCase() === 'failed') {
      bucket.failedCalls += 1
    }
  }

  return byUser
}

async function resolveUserProfiles(
  admin: SupabaseClient,
  userIds: string[]
): Promise<Map<string, { name: string; email: string }>> {
  const profileMap = new Map<string, { name: string; email: string }>()
  const realUserIds = userIds.filter((id) => id !== UNATTRIBUTED_USER_ID)
  if (realUserIds.length === 0) return profileMap

  const { data: profiles } = await admin
    .from('profiles')
    .select('id, email, name')
    .in('id', realUserIds)

  for (const profile of profiles || []) {
    profileMap.set(profile.id, {
      name: profile.name || profile.email?.split('@')[0] || 'Unknown User',
      email: profile.email || 'No email',
    })
  }

  const missingIds = realUserIds.filter((id) => !profileMap.has(id))
  if (missingIds.length > 0) {
    try {
      const { data: authData } = await admin.auth.admin.listUsers({ perPage: 1000 })
      for (const authUser of authData?.users || []) {
        if (!missingIds.includes(authUser.id)) continue
        profileMap.set(authUser.id, {
          name:
            authUser.user_metadata?.name ||
            authUser.email?.split('@')[0] ||
            `User ${authUser.id.substring(0, 8)}`,
          email: authUser.email || 'No email',
        })
      }
    } catch {
      // Fall back to truncated ids when auth admin is unavailable.
    }
  }

  for (const userId of missingIds) {
    if (!profileMap.has(userId)) {
      profileMap.set(userId, {
        name: `User ${userId.substring(0, 8)}`,
        email: 'Unknown',
      })
    }
  }

  return profileMap
}

export async function buildUserPlatformCostBreakdown(
  admin: SupabaseClient,
  filters: AiUsageQueryFilters = {}
): Promise<{ rows: UserPlatformCostRow[]; truncated: boolean; totalAiCostUsd: number }> {
  const { rows, truncated } = await fetchAiUsageSummaryRows(admin, filters, {})
  const byUser = aggregateByUser(rows)
  const profileMap = await resolveUserProfiles(admin, Object.keys(byUser))

  const breakdown: UserPlatformCostRow[] = Object.entries(byUser).map(([userId, stats]) => {
    if (userId === UNATTRIBUTED_USER_ID) {
      return {
        userId,
        name: 'Unattributed',
        email: '—',
        totalCostUsd: normalizeAiCostUsdForDisplay(stats.totalCostUsd) ?? 0,
        totalCalls: stats.totalCalls,
        totalTokens: stats.totalTokens,
        failedCalls: stats.failedCalls,
      }
    }

    const profile = profileMap.get(userId)
    return {
      userId,
      name: profile?.name || `User ${userId.substring(0, 8)}`,
      email: profile?.email || 'Unknown',
      totalCostUsd: normalizeAiCostUsdForDisplay(stats.totalCostUsd) ?? 0,
      totalCalls: stats.totalCalls,
      totalTokens: stats.totalTokens,
      failedCalls: stats.failedCalls,
    }
  })

  breakdown.sort((a, b) => b.totalCostUsd - a.totalCostUsd)

  const totalAiCostUsd = breakdown.reduce((sum, row) => sum + row.totalCostUsd, 0)

  return { rows: breakdown, truncated, totalAiCostUsd }
}
