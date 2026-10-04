import { generateText } from 'ai'
import { defaultOpenaiModel } from '@/lib/ai/default-openai-model'
import { estimateTaxSituation, type TaxEstimate } from './estimate'
import { calendarQuarter, quarterPlaybook } from './quarter'
import type { TaxLedgerTotals } from './classify'
import type { TaxAdvisorReport, TaxAdvisorSettings } from './types'

function money(n: number): string {
  const sign = n < 0 ? '-' : ''
  return `${sign}$${Math.abs(n).toFixed(0)}`
}

export function buildTaxEstimateFromSnapshot(
  settings: TaxAdvisorSettings,
  ledger: TaxLedgerTotals
): TaxEstimate {
  const profile = settings.profile
  return estimateTaxSituation({
    filingStatus: profile.filing_status,
    state: profile.state,
    includeQbi: profile.include_qbi,
    includeSelfEmployment: profile.filing_types.includes('self_employment'),
    w2Income: profile.w2_income_ytd,
    scheduleCNet: ledger.scheduleCIncome - ledger.scheduleCExpense,
    scheduleENet: ledger.rentalIncome - ledger.rentalExpense,
    personalIncome: ledger.personalIncome,
    federalPaid:
      profile.federal_withheld_ytd + profile.federal_estimated_paid + ledger.federalTaxPaid,
    statePaid: profile.state_withheld_ytd + profile.state_estimated_paid + ledger.stateTaxPaid,
  })
}

export async function composeTaxAdvisorReport(input: {
  settings: TaxAdvisorSettings
  ledger: TaxLedgerTotals
  estimate: TaxEstimate
  transactionCount: number
  daysElapsed: number
  daysInYear: number
  extraAnswers?: string[]
}): Promise<{
  report: TaxAdvisorReport
  raw: string
  generateResult: Awaited<ReturnType<typeof generateText>>
}> {
  const quarter = calendarQuarter()
  const nextYear = input.settings.profile.tax_year + 1
  const playbook = quarterPlaybook(quarter, nextYear)
  const { settings, ledger, estimate } = input

  const prompt = `
You are a CPA, enrolled-agent-minded tax strategist, and growth advisor. This is planning only — not a filing, audit, or legal opinion. Use the ledger and estimate numbers. Do not invent totals.

TAX YEAR ${settings.profile.tax_year} (day ${input.daysElapsed} of ${input.daysInYear})
Filing status: ${settings.profile.filing_status}
State: ${settings.profile.state || 'not set'}
Filing types: ${settings.profile.filing_types.join(', ')}
QBI modeled: ${settings.profile.include_qbi}
Profile notes: ${settings.profile.notes || 'none'}

ACTIVITIES
${
  settings.activities
    .map((a) => `- ${a.name} (${a.kind}) keywords: ${a.keywords.join(', ') || 'none'}`)
    .join('\n') || '- none named yet'
}

YTD + PLANNED LEDGER
Schedule C income ${money(ledger.scheduleCIncome)} / expenses ${money(ledger.scheduleCExpense)} / net ${money(ledger.scheduleCIncome - ledger.scheduleCExpense)}
Schedule E income ${money(ledger.rentalIncome)} / expenses ${money(ledger.rentalExpense)} / net ${money(ledger.rentalIncome - ledger.rentalExpense)}
Personal income ${money(ledger.personalIncome)} / personal expenses ${money(ledger.personalExpense)}
Unassigned income ${money(ledger.unassignedIncome)} / unassigned expenses ${money(ledger.unassignedExpense)}
Federal tax already observed ${money(ledger.federalTaxPaid)}; state tax observed ${money(ledger.stateTaxPaid)}
Transactions classified: ${input.transactionCount}
By activity:
${ledger.byActivity.map((row) => `- ${row.name}: in ${money(row.income)}, out ${money(row.expense)}, net ${money(row.net)}`).join('\n') || '- none'}
Largest classified lines:
${ledger.samples
  .slice(0, 16)
  .map((line) => `- ${line.date} ${line.name} ${money(line.amount)} [${line.bucket}]`)
  .join('\n')}

PLANNED REMAINING EXPENSES
${
  settings.planned_expenses
    .map((row) => `- ${row.name} ${money(row.amount)} ${row.notes || ''}`)
    .join('\n') || '- none listed'
}

ESTIMATE (2026 brackets / SE 15.3% of 92.35% / simplified QBI / approximate state)
AGI ${money(estimate.agi)}; taxable ${money(estimate.taxableIncome)}; standard deduction ${money(estimate.standardDeduction)}; QBI ${money(estimate.qbiDeduction)}
Federal income tax ${money(estimate.federalIncomeTax)}; SE tax ${money(estimate.seTax)}; addl Medicare ${money(estimate.additionalMedicare)}
Federal total ${money(estimate.federalTotal)}; federal still due ${money(estimate.federalDue)}
State (${estimate.stateLabel}) ${money(estimate.stateTax)}; state still due ${money(estimate.stateDue)}
Personal income-tax portion (federal income + state) ${money(estimate.personalIncomeTax)}
Combined remaining ${money(estimate.combinedDue)}

QUARTER STANCE
${playbook.title}
${playbook.stance}
${playbook.priorities.map((item) => `- ${item}`).join('\n')}

USER ANSWERS / EXTRA CONTEXT
${input.extraAnswers?.filter(Boolean).join('\n') || 'none yet'}

Return JSON only:
{
  "situation": "2-4 sentences on where the year stands",
  "federal_due_commentary": "What the federal remaining balance means",
  "state_due_commentary": "State remaining balance in plain language",
  "se_due_commentary": "Self-employment tax posture",
  "personal_due_commentary": "How the personal return is being driven by business/rental/W-2 mix",
  "questions": [
    {
      "question": "A specific question about remaining ordinary-and-necessary purchases, operations, or revenue",
      "why_it_matters": "Tax + growth reason",
      "theme": "expense|write_off|operations|revenue|personal"
    }
  ],
  "purchase_opportunities": [
    {
      "title": "A real operating need, not a lifestyle toy",
      "estimated_amount": 0,
      "tax_impact": "How it could reduce this year's taxable profit if ordinary and necessary",
      "growth_impact": "How it creates ${nextYear} Q1 revenue or capacity",
      "timing": "When to buy this quarter"
    }
  ],
  "quarter_actions": ["4-7 actions that match this quarter's stance"],
  "next_year_pipeline": ["How Q4/Q3 spend becomes ${nextYear} Q1 revenue"],
  "caveats": ["Material uncertainties, missing categories, or classification gaps"]
}

Rules:
- Ask 5-8 questions. Include: remaining expected business expenses this year; equipment/software/repairs/help that would grow operations or consulting; rental repairs vs improvements; whether unassigned income is business; estimated-tax cash reserve.
- Purchase ideas must be things the person might actually need for named activities. No "buy a car for the write-off" unless the ledger already shows vehicle-heavy operations.
- Q1 = cut and protect profit. Q2 = press working revenue. Q3 = scale and seed next year. Q4 = high-growth year-end positioning with real write-offs that also grow ${nextYear}.
- If classification is thin, say so and ask them to add keywords before trusting the dollar due.
`

  const result = await generateText({
    model: defaultOpenaiModel(),
    messages: [
      {
        role: 'system',
        content:
          'You are a CPA and growth-minded tax advisor. You estimate from classified transactions and ask strategic questions. You never claim to file a return. Return valid JSON only.',
      },
      { role: 'user', content: prompt },
    ],
  })

  return {
    report: normalizeTaxAdvisorReport(result.text),
    raw: result.text,
    generateResult: result,
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function asNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : fallback
}

function parseJson(text: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/, '')
  try {
    return JSON.parse(trimmed)
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/)
    if (!match) return null
    try {
      return JSON.parse(match[0])
    } catch {
      return null
    }
  }
}

export function normalizeTaxAdvisorReport(raw: unknown): TaxAdvisorReport {
  const parsed = typeof raw === 'string' ? parseJson(raw) : raw
  const obj = asRecord(parsed) ?? {}
  const questions = Array.isArray(obj.questions) ? obj.questions : []
  const purchases = Array.isArray(obj.purchase_opportunities) ? obj.purchase_opportunities : []
  const theme = (value: unknown): TaxAdvisorReport['questions'][number]['theme'] => {
    const t = asString(value, 'expense')
    if (t === 'write_off' || t === 'operations' || t === 'revenue' || t === 'personal') return t
    return 'expense'
  }

  return {
    situation: asString(
      obj.situation,
      'Run the Tax Advisor after you save a profile and sync this year’s transactions.'
    ),
    federal_due_commentary: asString(obj.federal_due_commentary),
    state_due_commentary: asString(obj.state_due_commentary),
    se_due_commentary: asString(obj.se_due_commentary),
    personal_due_commentary: asString(obj.personal_due_commentary),
    questions: questions
      .map((row) => {
        const item = asRecord(row) ?? {}
        return {
          question: asString(item.question),
          why_it_matters: asString(item.why_it_matters),
          theme: theme(item.theme),
        }
      })
      .filter((row) => row.question),
    purchase_opportunities: purchases
      .map((row) => {
        const item = asRecord(row) ?? {}
        return {
          title: asString(item.title),
          estimated_amount: asNumber(item.estimated_amount),
          tax_impact: asString(item.tax_impact),
          growth_impact: asString(item.growth_impact),
          timing: asString(item.timing),
        }
      })
      .filter((row) => row.title),
    quarter_actions: Array.isArray(obj.quarter_actions)
      ? obj.quarter_actions.map((item) => asString(item)).filter(Boolean)
      : [],
    next_year_pipeline: Array.isArray(obj.next_year_pipeline)
      ? obj.next_year_pipeline.map((item) => asString(item)).filter(Boolean)
      : [],
    caveats: Array.isArray(obj.caveats)
      ? obj.caveats.map((item) => asString(item)).filter(Boolean)
      : [],
  }
}
