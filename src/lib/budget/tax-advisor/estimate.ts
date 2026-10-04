import type { TaxFilingStatus } from './types'

type Bracket = { upTo: number; rate: number }

const FEDERAL_2026: Record<TaxFilingStatus, { standardDeduction: number; brackets: Bracket[] }> = {
  single: {
    standardDeduction: 16100,
    brackets: [
      { upTo: 12400, rate: 0.1 },
      { upTo: 50400, rate: 0.12 },
      { upTo: 105700, rate: 0.22 },
      { upTo: 201775, rate: 0.24 },
      { upTo: 256225, rate: 0.32 },
      { upTo: 640600, rate: 0.35 },
      { upTo: Infinity, rate: 0.37 },
    ],
  },
  mfs: {
    standardDeduction: 16100,
    brackets: [
      { upTo: 12400, rate: 0.1 },
      { upTo: 50400, rate: 0.12 },
      { upTo: 105700, rate: 0.22 },
      { upTo: 201775, rate: 0.24 },
      { upTo: 256225, rate: 0.32 },
      { upTo: 384350, rate: 0.35 },
      { upTo: Infinity, rate: 0.37 },
    ],
  },
  hoh: {
    standardDeduction: 24150,
    brackets: [
      { upTo: 17700, rate: 0.1 },
      { upTo: 67450, rate: 0.12 },
      { upTo: 105700, rate: 0.22 },
      { upTo: 201775, rate: 0.24 },
      { upTo: 256200, rate: 0.32 },
      { upTo: 640600, rate: 0.35 },
      { upTo: Infinity, rate: 0.37 },
    ],
  },
  mfj: {
    standardDeduction: 32200,
    brackets: [
      { upTo: 24800, rate: 0.1 },
      { upTo: 100800, rate: 0.12 },
      { upTo: 211400, rate: 0.22 },
      { upTo: 403550, rate: 0.24 },
      { upTo: 512450, rate: 0.32 },
      { upTo: 768700, rate: 0.35 },
      { upTo: Infinity, rate: 0.37 },
    ],
  },
  qss: {
    standardDeduction: 32200,
    brackets: [
      { upTo: 24800, rate: 0.1 },
      { upTo: 100800, rate: 0.12 },
      { upTo: 211400, rate: 0.22 },
      { upTo: 403550, rate: 0.24 },
      { upTo: 512450, rate: 0.32 },
      { upTo: 768700, rate: 0.35 },
      { upTo: Infinity, rate: 0.37 },
    ],
  },
}

export const SS_WAGE_BASE_2026 = 184500
export const SE_SOCIAL_RATE = 0.124
export const SE_MEDICARE_RATE = 0.029
export const SE_BASE_FACTOR = 0.9235
export const ADDITIONAL_MEDICARE_RATE = 0.009

const ADDITIONAL_MEDICARE_THRESHOLD: Record<TaxFilingStatus, number> = {
  single: 200000,
  hoh: 200000,
  qss: 250000,
  mfj: 250000,
  mfs: 125000,
}

/** Approximate 2026 state income-tax treatment for earned/business income. */
const STATE_RATES: Record<string, { rate: number; label: string }> = {
  AK: { rate: 0, label: 'No state income tax' },
  FL: { rate: 0, label: 'No state income tax' },
  NV: { rate: 0, label: 'No state income tax' },
  SD: { rate: 0, label: 'No state income tax' },
  TX: { rate: 0, label: 'No state income tax' },
  WY: { rate: 0, label: 'No state income tax' },
  WA: { rate: 0, label: 'No wage income tax (capital gains may apply)' },
  TN: { rate: 0, label: 'No wage income tax' },
  NH: { rate: 0, label: 'No wage income tax' },
  CO: { rate: 0.044, label: 'Flat ~4.4%' },
  IL: { rate: 0.0495, label: 'Flat 4.95%' },
  IN: { rate: 0.0305, label: 'Flat ~3.05%' },
  KY: { rate: 0.04, label: 'Flat 4%' },
  MA: { rate: 0.05, label: 'Flat 5% (surtax may apply at high income)' },
  MI: { rate: 0.0425, label: 'Flat 4.25%' },
  NC: { rate: 0.0425, label: 'Flat 4.25%' },
  PA: { rate: 0.0307, label: 'Flat 3.07%' },
  UT: { rate: 0.0455, label: 'Flat 4.55%' },
  AZ: { rate: 0.025, label: 'Flat 2.5%' },
  GA: { rate: 0.0539, label: 'Flat ~5.39%' },
  ID: { rate: 0.05695, label: 'Flat ~5.695%' },
  IA: { rate: 0.038, label: 'Flat ~3.8%' },
  MS: { rate: 0.044, label: 'Flat 4.4%' },
  AL: { rate: 0.05, label: 'Progressive, ~5% top' },
  AR: { rate: 0.039, label: 'Progressive, ~3.9% top' },
  CA: { rate: 0.093, label: 'Progressive — using ~9.3% mid/upper estimate' },
  CT: { rate: 0.0699, label: 'Progressive, ~6.99% mid/upper' },
  DE: { rate: 0.066, label: 'Progressive, ~6.6% top' },
  DC: { rate: 0.085, label: 'Progressive, ~8.5% mid/upper' },
  HI: { rate: 0.0825, label: 'Progressive, ~8.25% mid/upper' },
  KS: { rate: 0.057, label: 'Progressive, ~5.7% top' },
  LA: { rate: 0.0425, label: 'Progressive / flat mix ~4.25%' },
  ME: { rate: 0.0715, label: 'Progressive, ~7.15% top' },
  MD: { rate: 0.0575, label: 'Progressive, ~5.75% plus local' },
  MN: { rate: 0.0785, label: 'Progressive, ~7.85% mid/upper' },
  MO: { rate: 0.048, label: 'Progressive, ~4.8% top' },
  MT: { rate: 0.059, label: 'Progressive, ~5.9% top' },
  NE: { rate: 0.052, label: 'Progressive, ~5.2% top' },
  NJ: { rate: 0.0637, label: 'Progressive, ~6.37% mid/upper' },
  NM: { rate: 0.059, label: 'Progressive, ~5.9% top' },
  NY: { rate: 0.0685, label: 'Progressive, ~6.85% mid/upper (local extra)' },
  ND: { rate: 0.025, label: 'Progressive, ~2.5% top' },
  OH: { rate: 0.035, label: 'Progressive, ~3.5% mid plus school/city' },
  OK: { rate: 0.0475, label: 'Progressive, ~4.75% top' },
  OR: { rate: 0.0875, label: 'Progressive, ~8.75% mid/upper' },
  RI: { rate: 0.0599, label: 'Progressive, ~5.99% top' },
  SC: { rate: 0.062, label: 'Progressive, ~6.2% top' },
  VA: { rate: 0.0575, label: 'Progressive, ~5.75% top' },
  VT: { rate: 0.076, label: 'Progressive, ~7.6% mid/upper' },
  WI: { rate: 0.0765, label: 'Progressive, ~7.65% mid/upper' },
  WV: { rate: 0.0512, label: 'Progressive, ~5.12% top' },
}

export function applyBrackets(taxable: number, brackets: Bracket[]): number {
  if (taxable <= 0) return 0
  let tax = 0
  let prior = 0
  for (const bracket of brackets) {
    const slice = Math.min(taxable, bracket.upTo) - prior
    if (slice > 0) tax += slice * bracket.rate
    if (taxable <= bracket.upTo) break
    prior = bracket.upTo
  }
  return tax
}

export function federalIncomeTax2026(taxableIncome: number, status: TaxFilingStatus): number {
  return applyBrackets(taxableIncome, FEDERAL_2026[status].brackets)
}

export function standardDeduction2026(status: TaxFilingStatus): number {
  return FEDERAL_2026[status].standardDeduction
}

export function selfEmploymentTax(
  netScheduleC: number,
  w2Wages = 0
): {
  seTaxable: number
  social: number
  medicare: number
  total: number
  deductibleHalf: number
} {
  const profit = Math.max(0, netScheduleC)
  const seTaxable = profit * SE_BASE_FACTOR
  const remainingSsBase = Math.max(0, SS_WAGE_BASE_2026 - Math.max(0, w2Wages))
  const socialBase = Math.min(seTaxable, remainingSsBase)
  const social = socialBase * SE_SOCIAL_RATE
  const medicare = seTaxable * SE_MEDICARE_RATE
  const total = social + medicare
  return {
    seTaxable,
    social,
    medicare,
    total,
    deductibleHalf: total * 0.5,
  }
}

export function additionalMedicareTax(earned: number, status: TaxFilingStatus): number {
  const over = Math.max(0, earned - ADDITIONAL_MEDICARE_THRESHOLD[status])
  return over * ADDITIONAL_MEDICARE_RATE
}

export function stateIncomeTaxEstimate(
  taxableIncome: number,
  state: string
): { tax: number; rate: number; label: string } {
  const code = state.trim().toUpperCase()
  const row = STATE_RATES[code]
  if (!row) {
    return {
      tax: 0,
      rate: 0,
      label: code
        ? 'State not in the estimator — enter payments manually and treat the state due as a planning placeholder.'
        : 'Select a state to estimate state tax.',
    }
  }
  return {
    tax: Math.max(0, taxableIncome) * row.rate,
    rate: row.rate,
    label: row.label,
  }
}

export type TaxEstimateInput = {
  filingStatus: TaxFilingStatus
  state: string
  includeQbi: boolean
  includeSelfEmployment: boolean
  w2Income: number
  scheduleCNet: number
  scheduleENet: number
  personalIncome: number
  federalPaid: number
  statePaid: number
}

export type TaxEstimate = {
  scheduleCNet: number
  scheduleENet: number
  seTax: number
  seDeductibleHalf: number
  qbiDeduction: number
  agi: number
  standardDeduction: number
  taxableIncome: number
  federalIncomeTax: number
  additionalMedicare: number
  federalTotal: number
  federalDue: number
  stateTax: number
  stateRate: number
  stateLabel: string
  stateDue: number
  personalIncomeTax: number
  combinedDue: number
}

export function estimateTaxSituation(input: TaxEstimateInput): TaxEstimate {
  const se = input.includeSelfEmployment
    ? selfEmploymentTax(input.scheduleCNet, input.w2Income)
    : {
        seTaxable: 0,
        social: 0,
        medicare: 0,
        total: 0,
        deductibleHalf: 0,
      }

  const qbiBase = Math.max(0, input.scheduleCNet) + Math.max(0, input.scheduleENet)
  const agiBeforeQbi =
    Math.max(0, input.w2Income) +
    input.scheduleCNet +
    input.scheduleENet +
    Math.max(0, input.personalIncome) -
    se.deductibleHalf

  const standard = standardDeduction2026(input.filingStatus)
  const incomeAfterStandard = Math.max(0, agiBeforeQbi - standard)
  const qbiDeduction = input.includeQbi ? Math.min(qbiBase * 0.2, incomeAfterStandard * 0.2) : 0
  const taxableIncome = Math.max(0, incomeAfterStandard - qbiDeduction)
  const federalIncomeTax = federalIncomeTax2026(taxableIncome, input.filingStatus)
  const additionalMedicare = additionalMedicareTax(
    Math.max(0, input.w2Income) + se.seTaxable,
    input.filingStatus
  )
  const federalTotal = federalIncomeTax + se.total + additionalMedicare
  const federalDue = federalTotal - input.federalPaid
  const state = stateIncomeTaxEstimate(taxableIncome, input.state)
  const stateDue = state.tax - input.statePaid

  return {
    scheduleCNet: input.scheduleCNet,
    scheduleENet: input.scheduleENet,
    seTax: se.total,
    seDeductibleHalf: se.deductibleHalf,
    qbiDeduction,
    agi: agiBeforeQbi,
    standardDeduction: standard,
    taxableIncome,
    federalIncomeTax,
    additionalMedicare,
    federalTotal,
    federalDue,
    stateTax: state.tax,
    stateRate: state.rate,
    stateLabel: state.label,
    stateDue,
    personalIncomeTax: federalIncomeTax + state.tax,
    combinedDue: federalDue + stateDue,
  }
}

export const US_STATES = [
  'AL',
  'AK',
  'AZ',
  'AR',
  'CA',
  'CO',
  'CT',
  'DC',
  'DE',
  'FL',
  'GA',
  'HI',
  'IA',
  'ID',
  'IL',
  'IN',
  'KS',
  'KY',
  'LA',
  'MA',
  'MD',
  'ME',
  'MI',
  'MN',
  'MO',
  'MS',
  'MT',
  'NC',
  'ND',
  'NE',
  'NH',
  'NJ',
  'NM',
  'NV',
  'NY',
  'OH',
  'OK',
  'OR',
  'PA',
  'RI',
  'SC',
  'SD',
  'TN',
  'TX',
  'UT',
  'VA',
  'VT',
  'WA',
  'WI',
  'WV',
  'WY',
] as const
