import {
  DEFAULT_TAX_PROFILE,
  TAX_ACTIVITY_KINDS,
  TAX_BUCKETS,
  TAX_FILING_STATUSES,
  TAX_FILING_TYPES,
  type TaxAdvisorActivity,
  type TaxAdvisorCategoryRule,
  type TaxAdvisorPlannedExpense,
  type TaxAdvisorProfile,
  type TaxAdvisorSettings,
  type TaxActivityKind,
  type TaxBucket,
  type TaxFilingStatus,
  type TaxFilingType,
} from './types'

function asNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : fallback
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    if (typeof value === 'string' && value.trim()) {
      return value
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
    }
    return []
  }
  return value.map((item) => String(item).trim()).filter(Boolean)
}

export function parseProfile(raw: unknown, year = new Date().getFullYear()): TaxAdvisorProfile {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const fallback = DEFAULT_TAX_PROFILE(year)
  const filingStatus = asString(source.filing_status, fallback.filing_status)
  const filingTypes = asStringArray(source.filing_types).filter((item): item is TaxFilingType =>
    (TAX_FILING_TYPES as readonly string[]).includes(item)
  )

  return {
    tax_year: Math.max(2020, Math.min(2100, Math.round(asNumber(source.tax_year, year)))),
    filing_status: (TAX_FILING_STATUSES as readonly string[]).includes(filingStatus)
      ? (filingStatus as TaxFilingStatus)
      : fallback.filing_status,
    state: asString(source.state, '').toUpperCase().slice(0, 2),
    dependents: Math.max(0, Math.round(asNumber(source.dependents, 0))),
    filing_types: filingTypes.length > 0 ? filingTypes : fallback.filing_types,
    include_qbi: source.include_qbi !== false,
    w2_income_ytd: Math.max(0, asNumber(source.w2_income_ytd, 0)),
    federal_withheld_ytd: Math.max(0, asNumber(source.federal_withheld_ytd, 0)),
    state_withheld_ytd: Math.max(0, asNumber(source.state_withheld_ytd, 0)),
    federal_estimated_paid: Math.max(0, asNumber(source.federal_estimated_paid, 0)),
    state_estimated_paid: Math.max(0, asNumber(source.state_estimated_paid, 0)),
    notes: asString(source.notes, ''),
  }
}

export function parseActivities(raw: unknown): TaxAdvisorActivity[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((row, index) => {
      const source = row && typeof row === 'object' ? (row as Record<string, unknown>) : {}
      const kind = asString(source.kind, 'schedule_c')
      const name = asString(source.name)
      if (!name) return null
      return {
        id: asString(source.id) || undefined,
        name,
        kind: (TAX_ACTIVITY_KINDS as readonly string[]).includes(kind)
          ? (kind as TaxActivityKind)
          : 'schedule_c',
        keywords: asStringArray(source.keywords),
        notes: asString(source.notes),
        sort_order: Math.round(asNumber(source.sort_order, index)),
      } satisfies TaxAdvisorActivity
    })
    .filter((row): row is TaxAdvisorActivity => row != null)
}

export function parseRules(raw: unknown): TaxAdvisorCategoryRule[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((row) => {
      const source = row && typeof row === 'object' ? (row as Record<string, unknown>) : {}
      const keyword = asString(source.keyword)
      const bucket = asString(source.bucket)
      if (!keyword || !(TAX_BUCKETS as readonly string[]).includes(bucket)) return null
      return {
        id: asString(source.id) || undefined,
        keyword,
        bucket: bucket as TaxBucket,
        activity_id: asString(source.activity_id) || null,
      } satisfies TaxAdvisorCategoryRule
    })
    .filter((row): row is TaxAdvisorCategoryRule => row != null)
}

export function parsePlannedExpenses(raw: unknown): TaxAdvisorPlannedExpense[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((row) => {
      const source = row && typeof row === 'object' ? (row as Record<string, unknown>) : {}
      const name = asString(source.name)
      if (!name) return null
      return {
        id: asString(source.id) || undefined,
        activity_id: asString(source.activity_id) || null,
        name,
        amount: Math.max(0, asNumber(source.amount, 0)),
        expected_date: asString(source.expected_date) || null,
        notes: asString(source.notes),
      } satisfies TaxAdvisorPlannedExpense
    })
    .filter((row): row is TaxAdvisorPlannedExpense => row != null)
}

export function parseSettings(raw: unknown, year = new Date().getFullYear()): TaxAdvisorSettings {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return {
    profile: parseProfile(source.profile, year),
    activities: parseActivities(source.activities),
    rules: parseRules(source.rules),
    planned_expenses: parsePlannedExpenses(source.planned_expenses),
  }
}
