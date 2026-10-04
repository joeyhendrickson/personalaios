export const TAX_FILING_STATUSES = ['single', 'mfj', 'mfs', 'hoh', 'qss'] as const
export type TaxFilingStatus = (typeof TAX_FILING_STATUSES)[number]

export const TAX_FILING_TYPES = [
  'schedule_c',
  'schedule_e',
  'self_employment',
  'w2',
  'personal',
] as const
export type TaxFilingType = (typeof TAX_FILING_TYPES)[number]

export const TAX_ACTIVITY_KINDS = ['schedule_c', 'schedule_e', 'personal', 'w2', 'other'] as const
export type TaxActivityKind = (typeof TAX_ACTIVITY_KINDS)[number]

export const TAX_BUCKETS = [
  'schedule_c_income',
  'schedule_c_expense',
  'rental_income',
  'rental_expense',
  'personal_income',
  'personal_expense',
  'tax_payment_federal',
  'tax_payment_state',
  'tax_payment_other',
  'transfer_ignore',
] as const
export type TaxBucket = (typeof TAX_BUCKETS)[number]

export type TaxAdvisorProfile = {
  tax_year: number
  filing_status: TaxFilingStatus
  state: string
  dependents: number
  filing_types: TaxFilingType[]
  include_qbi: boolean
  w2_income_ytd: number
  federal_withheld_ytd: number
  state_withheld_ytd: number
  federal_estimated_paid: number
  state_estimated_paid: number
  notes: string
}

export type TaxAdvisorActivity = {
  id?: string
  name: string
  kind: TaxActivityKind
  keywords: string[]
  notes: string
  sort_order: number
}

export type TaxAdvisorCategoryRule = {
  id?: string
  keyword: string
  bucket: TaxBucket
  activity_id?: string | null
}

export type TaxAdvisorPlannedExpense = {
  id?: string
  activity_id?: string | null
  name: string
  amount: number
  expected_date?: string | null
  notes: string
}

export type TaxAdvisorSettings = {
  profile: TaxAdvisorProfile
  activities: TaxAdvisorActivity[]
  rules: TaxAdvisorCategoryRule[]
  planned_expenses: TaxAdvisorPlannedExpense[]
}

export const DEFAULT_TAX_PROFILE = (year = new Date().getFullYear()): TaxAdvisorProfile => ({
  tax_year: year,
  filing_status: 'single',
  state: '',
  dependents: 0,
  filing_types: ['schedule_c', 'schedule_e', 'self_employment'],
  include_qbi: true,
  w2_income_ytd: 0,
  federal_withheld_ytd: 0,
  state_withheld_ytd: 0,
  federal_estimated_paid: 0,
  state_estimated_paid: 0,
  notes: '',
})

export const FILING_STATUS_LABELS: Record<TaxFilingStatus, string> = {
  single: 'Single',
  mfj: 'Married filing jointly',
  mfs: 'Married filing separately',
  hoh: 'Head of household',
  qss: 'Qualifying surviving spouse',
}

export const FILING_TYPE_LABELS: Record<TaxFilingType, string> = {
  schedule_c: 'Schedule C — business / consulting',
  schedule_e: 'Schedule E — rental',
  self_employment: 'Self-employment tax',
  w2: 'W-2 wages',
  personal: 'Personal return only',
}

export const ACTIVITY_KIND_LABELS: Record<TaxActivityKind, string> = {
  schedule_c: 'Schedule C',
  schedule_e: 'Schedule E',
  personal: 'Personal',
  w2: 'W-2',
  other: 'Other',
}

export type TaxAdvisorReport = {
  situation: string
  federal_due_commentary: string
  state_due_commentary: string
  se_due_commentary: string
  personal_due_commentary: string
  questions: Array<{
    question: string
    why_it_matters: string
    theme: 'expense' | 'write_off' | 'operations' | 'revenue' | 'personal'
  }>
  purchase_opportunities: Array<{
    title: string
    estimated_amount: number
    tax_impact: string
    growth_impact: string
    timing: string
  }>
  quarter_actions: string[]
  next_year_pipeline: string[]
  caveats: string[]
}

export const BUCKET_LABELS: Record<TaxBucket, string> = {
  schedule_c_income: 'Schedule C income',
  schedule_c_expense: 'Schedule C expense',
  rental_income: 'Rental income',
  rental_expense: 'Rental expense',
  personal_income: 'Personal income',
  personal_expense: 'Personal expense',
  tax_payment_federal: 'Federal tax paid',
  tax_payment_state: 'State tax paid',
  tax_payment_other: 'Other tax paid',
  transfer_ignore: 'Ignore / transfer',
}
