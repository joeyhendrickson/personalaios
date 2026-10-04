import { describe, expect, it } from 'vitest'
import { normalizeBudgetAnalysis, parseBudgetAnalysisText } from './normalize-budget-analysis'

describe('parseBudgetAnalysisText', () => {
  it('parses JSON wrapped in markdown fences', () => {
    const parsed = parseBudgetAnalysisText(
      '```json\n{"financial_health":{"score":82,"assessment":"Good"}}\n```'
    )
    expect(parsed).toEqual({
      financial_health: { score: 82, assessment: 'Good' },
    })
  })

  it('extracts the first JSON object from surrounding text', () => {
    const parsed = parseBudgetAnalysisText(
      'Here is your analysis:\n{"financial_health":{"score":55}}\nThanks!'
    )
    expect(parsed).toEqual({ financial_health: { score: 55 } })
  })
})

describe('normalizeBudgetAnalysis', () => {
  it('fills required UI fields when the model returns a partial payload', () => {
    const normalized = normalizeBudgetAnalysis(
      { financial_health: { score: 61, assessment: 'Needs work' } },
      { totalExpenses: 1200, totalIncome: 3000 }
    )

    expect(normalized.financial_health.score).toBe(61)
    expect(normalized.financial_health.strengths.length).toBeGreaterThan(0)
    expect(normalized.financial_health.concerns.length).toBeGreaterThan(0)
    expect(normalized.savings_opportunities).toHaveLength(1)
    expect(normalized.actionable_insights).toHaveLength(1)
    expect(normalized.budget_recommendations.income_allocation.needs).toBe(50)
    expect(normalized.monthly_budget_suggestion.total_income).toBe(3000)
  })

  it('keeps CPA and profitability advisory fields when the model returns them', () => {
    const normalized = normalizeBudgetAnalysis({
      cash_flow_brief: {
        period_verdict: 'Surplus from payroll and one client deposit.',
        net_profit_commentary: 'Income exceeded classified expenses.',
        margin_commentary: 'Margin is healthy if dining-out stays capped.',
        liquidity_notes: ['Two large transfers should stay off the P&L.'],
      },
      cpa_insights: {
        bookkeeping_notes: ['Venmo inflows are not on expected income.'],
        tax_planning_notes: ['Separate business merchants from household spend.'],
        risk_flags: ['DoorDash is 18% of expenses.'],
      },
      profitability_opportunities: [
        {
          title: 'Productize Venmo work',
          type: 'raise_income',
          estimated_monthly_impact: 400,
          evidence: '3 Venmo deposits totaling $250 in this period',
          recommendation: 'Invoice the repeat payer instead of casual transfers.',
          confidence: 'high',
        },
      ],
      growth_strategy: {
        summary: 'Cut dining leak and bill the informal work.',
        income_plays: ['Convert the repeat Venmo payer to a monthly retainer.'],
        investment_vs_waste: ['Adobe is an investment; DoorDash is not.'],
        next_90_days: ['Cap dining, invoice the client, move surplus to reserves.'],
      },
    })

    expect(normalized.cash_flow_brief?.period_verdict).toContain('Surplus')
    expect(normalized.cpa_insights?.risk_flags).toEqual(['DoorDash is 18% of expenses.'])
    expect(normalized.profitability_opportunities?.[0]?.type).toBe('raise_income')
    expect(normalized.profitability_opportunities?.[0]?.estimated_monthly_impact).toBe(400)
    expect(normalized.growth_strategy?.next_90_days).toHaveLength(1)
  })

  it('returns a render-safe empty-state analysis', () => {
    const normalized = normalizeBudgetAnalysis(null, {
      emptyMessage: 'No transactions found. Please sync your bank accounts first.',
    })

    expect(normalized.financial_health.assessment).toContain('No transactions found')
    expect(normalized.savings_opportunities).toHaveLength(1)
    expect(normalized.actionable_insights[0].priority).toBe('medium')
  })

  it('does not use raw model JSON as the assessment or other prose fields', () => {
    const dump = JSON.stringify({
      financial_health: { score: 40, assessment: 'hidden' },
      spending_patterns: { trends: ['ok'] },
    })
    const normalized = normalizeBudgetAnalysis(
      { financial_health: { score: 74, assessment: dump, strengths: [dump] } },
      { rawText: dump, totalExpenses: 500, totalIncome: 2000 }
    )

    expect(normalized.financial_health.assessment).not.toContain('{')
    expect(normalized.financial_health.assessment).not.toContain('"financial_health"')
    expect(normalized.financial_health.strengths.every((item) => !item.includes('{'))).toBe(true)
    expect(normalized.savings_opportunities[0].recommendation).not.toContain('{')
    expect(normalized.monthly_budget_suggestion.breakdown).not.toContain('{')
    expect(normalized.spending_patterns.discrepancies?.expected_vs_actual_income).not.toContain('{')
  })
})
