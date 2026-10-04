import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { env } from '@/lib/env'
import { resolveOpenAIModelId } from '@/lib/ai/openai-model-id'
import { logAfterVercelSdkCall } from '@/lib/ai/usage-logger'
import {
  loadTaxAdvisorSettings,
  TAX_ADVISOR_MIGRATION_ERROR,
} from '@/lib/budget/tax-advisor/settings'
import { fetchTaxYearTransactions, buildTaxYearSnapshot } from '@/lib/budget/tax-advisor/collect'
import {
  buildTaxEstimateFromSnapshot,
  composeTaxAdvisorReport,
} from '@/lib/budget/tax-advisor/compose'
import { calendarQuarter, quarterPlaybook } from '@/lib/budget/tax-advisor/quarter'
import { parseSettings } from '@/lib/budget/tax-advisor/validate'

export async function POST(request: NextRequest) {
  try {
    if (!env.OPENAI_API_KEY) {
      return NextResponse.json({ error: 'OpenAI API key not configured' }, { status: 500 })
    }

    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const extraAnswers = Array.isArray(body.answers)
      ? body.answers.map((item: unknown) => String(item || '').trim()).filter(Boolean)
      : []

    const loaded = await loadTaxAdvisorSettings(supabase, user.id)
    if (loaded.missingTable) {
      return NextResponse.json({ error: TAX_ADVISOR_MIGRATION_ERROR }, { status: 409 })
    }

    const settings = body.profile || body.activities ? parseSettings(body) : loaded.settings
    const transactions = await fetchTaxYearTransactions(
      supabase,
      user.id,
      settings.profile.tax_year
    )
    const snapshot = buildTaxYearSnapshot(settings, transactions)
    const estimate = buildTaxEstimateFromSnapshot(settings, snapshot.ledger)
    const quarter = calendarQuarter()
    const playbook = quarterPlaybook(quarter, settings.profile.tax_year + 1)

    const startMs = Date.now()
    const modelId = resolveOpenAIModelId()
    const { report, generateResult } = await composeTaxAdvisorReport({
      settings,
      ledger: snapshot.ledger,
      estimate,
      transactionCount: snapshot.transactionCount,
      daysElapsed: snapshot.progress.daysElapsed,
      daysInYear: snapshot.progress.daysInYear,
      extraAnswers,
    })

    void logAfterVercelSdkCall({
      startMs,
      userId: user.id,
      module: 'budget_advisor',
      action: 'tax_advisor_report',
      route: '/api/budget/tax-advisor/report',
      model: modelId,
      description: 'Tax Advisor year-to-date report',
      result: generateResult,
    }).catch((error) => console.error('tax advisor usage log', error))

    const lastReport = {
      report,
      estimate,
      ledger: {
        scheduleCIncome: snapshot.ledger.scheduleCIncome,
        scheduleCExpense: snapshot.ledger.scheduleCExpense,
        rentalIncome: snapshot.ledger.rentalIncome,
        rentalExpense: snapshot.ledger.rentalExpense,
        personalIncome: snapshot.ledger.personalIncome,
        federalTaxPaid: snapshot.ledger.federalTaxPaid,
        stateTaxPaid: snapshot.ledger.stateTaxPaid,
        unassignedIncome: snapshot.ledger.unassignedIncome,
        unassignedExpense: snapshot.ledger.unassignedExpense,
        byActivity: snapshot.ledger.byActivity,
        samples: snapshot.ledger.samples,
      },
      progress: snapshot.progress,
      quarter,
      playbook,
      transaction_count: snapshot.transactionCount,
      generated_at: new Date().toISOString(),
    }

    await supabase
      .from('budget_tax_profiles')
      .update({ last_report: lastReport, updated_at: new Date().toISOString() })
      .eq('user_id', user.id)

    return NextResponse.json({
      success: true,
      ...lastReport,
    })
  } catch (error) {
    console.error('tax advisor report', error)
    return NextResponse.json(
      {
        error: 'Failed to generate tax advisor report',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
