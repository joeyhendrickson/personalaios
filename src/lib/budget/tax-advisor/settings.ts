import type { SupabaseClient } from '@supabase/supabase-js'
import { parseActivities, parsePlannedExpenses, parseProfile, parseRules } from './validate'
import { DEFAULT_TAX_PROFILE, type TaxAdvisorSettings } from './types'

function isMissingTable(error: { message?: string; code?: string } | null): boolean {
  const message = (error?.message || '').toLowerCase()
  return (
    error?.code === '42P01' ||
    message.includes('budget_tax_profiles') ||
    message.includes('does not exist')
  )
}

export const TAX_ADVISOR_MIGRATION_ERROR =
  'Tax Advisor tables are not in the database yet. Run supabase/migrations/103_budget_tax_advisor.sql.'

export async function loadTaxAdvisorSettings(
  supabase: SupabaseClient,
  userId: string
): Promise<{ settings: TaxAdvisorSettings; lastReport: unknown; missingTable: boolean }> {
  const year = new Date().getFullYear()
  const [profileResult, activitiesResult, rulesResult, plannedResult] = await Promise.all([
    supabase.from('budget_tax_profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase
      .from('budget_tax_activities')
      .select('*')
      .eq('user_id', userId)
      .order('sort_order', { ascending: true }),
    supabase.from('budget_tax_category_rules').select('*').eq('user_id', userId),
    supabase
      .from('budget_tax_planned_expenses')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ])

  if (
    isMissingTable(profileResult.error) ||
    isMissingTable(activitiesResult.error) ||
    isMissingTable(rulesResult.error) ||
    isMissingTable(plannedResult.error)
  ) {
    return {
      settings: {
        profile: DEFAULT_TAX_PROFILE(year),
        activities: [],
        rules: [],
        planned_expenses: [],
      },
      lastReport: null,
      missingTable: true,
    }
  }

  return {
    missingTable: false,
    lastReport: profileResult.data?.last_report ?? null,
    settings: {
      profile: parseProfile(profileResult.data, year),
      activities: parseActivities(activitiesResult.data || []),
      rules: parseRules(rulesResult.data || []),
      planned_expenses: parsePlannedExpenses(plannedResult.data || []),
    },
  }
}

async function replaceChildren(
  supabase: SupabaseClient,
  table: string,
  userId: string,
  rows: Record<string, unknown>[]
): Promise<string | null> {
  const { error: deleteError } = await supabase.from(table).delete().eq('user_id', userId)
  if (deleteError) return deleteError.message
  if (rows.length === 0) return null
  const { error } = await supabase.from(table).insert(rows)
  return error?.message ?? null
}

export async function saveTaxAdvisorSettings(
  supabase: SupabaseClient,
  userId: string,
  settings: TaxAdvisorSettings
): Promise<{ error: string | null; settings?: TaxAdvisorSettings }> {
  const { error: profileError } = await supabase.from('budget_tax_profiles').upsert(
    {
      user_id: userId,
      tax_year: settings.profile.tax_year,
      filing_status: settings.profile.filing_status,
      state: settings.profile.state,
      dependents: settings.profile.dependents,
      filing_types: settings.profile.filing_types,
      include_qbi: settings.profile.include_qbi,
      w2_income_ytd: settings.profile.w2_income_ytd,
      federal_withheld_ytd: settings.profile.federal_withheld_ytd,
      state_withheld_ytd: settings.profile.state_withheld_ytd,
      federal_estimated_paid: settings.profile.federal_estimated_paid,
      state_estimated_paid: settings.profile.state_estimated_paid,
      notes: settings.profile.notes || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  )
  if (profileError) {
    if (isMissingTable(profileError)) return { error: TAX_ADVISOR_MIGRATION_ERROR }
    return { error: profileError.message }
  }

  const activityRows = settings.activities.map((activity, index) => ({
    ...(activity.id ? { id: activity.id } : {}),
    user_id: userId,
    name: activity.name,
    kind: activity.kind,
    keywords: activity.keywords,
    notes: activity.notes || null,
    sort_order: activity.sort_order ?? index,
  }))

  const activityError = await replaceChildren(
    supabase,
    'budget_tax_activities',
    userId,
    activityRows
  )
  if (activityError) return { error: activityError }

  const { data: savedActivities } = await supabase
    .from('budget_tax_activities')
    .select('id, name')
    .eq('user_id', userId)
  const idByName = new Map((savedActivities || []).map((row) => [row.name, row.id as string]))
  const validIds = new Set((savedActivities || []).map((row) => row.id as string))

  const resolveActivityId = (id?: string | null) => {
    if (!id) return null
    if (validIds.has(id)) return id
    return idByName.get(id) ?? null
  }

  const ruleError = await replaceChildren(
    supabase,
    'budget_tax_category_rules',
    userId,
    settings.rules.map((rule) => ({
      user_id: userId,
      keyword: rule.keyword,
      bucket: rule.bucket,
      activity_id: resolveActivityId(rule.activity_id),
    }))
  )
  if (ruleError) return { error: ruleError }

  const plannedError = await replaceChildren(
    supabase,
    'budget_tax_planned_expenses',
    userId,
    settings.planned_expenses.map((expense) => ({
      user_id: userId,
      name: expense.name,
      amount: expense.amount,
      expected_date: expense.expected_date || null,
      notes: expense.notes || null,
      activity_id: resolveActivityId(expense.activity_id),
    }))
  )
  if (plannedError) return { error: plannedError }

  const loaded = await loadTaxAdvisorSettings(supabase, userId)
  return { error: null, settings: loaded.settings }
}
