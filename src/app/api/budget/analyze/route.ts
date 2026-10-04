import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { generateText } from 'ai'
import { env } from '@/lib/env'
import { defaultOpenaiModel } from '@/lib/ai/default-openai-model'
import { resolveOpenAIModelId } from '@/lib/ai/openai-model-id'
import { logAfterVercelSdkCall, normalizeUsageFromVercelAI } from '@/lib/ai/usage-logger'
import { fingerprintTransactionSet } from '@/lib/budget/verified-period-cache'
import {
  normalizeBudgetAnalysis,
  parseBudgetAnalysisText,
} from '@/lib/budget/normalize-budget-analysis'
import { computeExpectedCategoryActuals } from '@/lib/budget/match-expected-category-actuals'
import { collapseLedgerDuplicates } from '@/lib/budget/collapse-ledger-duplicates'
import {
  buildBudgetAnalysisEvidence,
  formatAnalysisEvidenceForPrompt,
} from '@/lib/budget/build-analysis-evidence'

export async function POST(request: NextRequest) {
  try {
    // Check if OpenAI API key is configured
    if (!env.OPENAI_API_KEY || env.OPENAI_API_KEY.trim() === '') {
      return NextResponse.json(
        {
          error: 'OpenAI API key not configured',
          details: 'Please add OPENAI_API_KEY to your environment variables',
        },
        { status: 500 }
      )
    }

    const supabase = await createClient()

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { start_date, end_date, analysis_type = 'comprehensive' } = body

    // Set default date range if not provided (last 3 months)
    const endDate = end_date || new Date().toISOString().split('T')[0]
    const startDate =
      start_date || new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]

    // Fetch user's goals/strategies related to income, business, and budget
    const { data: goals, error: goalsError } = await supabase
      .from('goals')
      .select('*')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .order('priority_level', { ascending: true })

    if (goalsError) {
      console.error('Error fetching goals for budget analysis:', goalsError)
    }

    // Fetch expected income and expenses
    const [expectedIncomeResult, expectedExpensesResult] = await Promise.all([
      supabase.from('expected_income').select('*').eq('user_id', user.id).eq('is_active', true),
      supabase.from('expected_expenses').select('*').eq('user_id', user.id).eq('is_active', true),
    ])

    const expectedIncome = expectedIncomeResult.data || []
    const expectedExpenses = expectedExpensesResult.data || []

    // Get user's bank connection IDs first (to support both schema variants)
    const { data: userConnections, error: connectionsError } = await supabase
      .from('bank_connections')
      .select('id, status')
      .eq('user_id', user.id)

    if (connectionsError) {
      console.error('Error fetching bank connections:', connectionsError)
    }

    const activeConnections = (userConnections || []).filter(
      (connection) => connection.status === 'active'
    )
    const connectionsForLedger =
      activeConnections.length > 0 ? activeConnections : userConnections || []
    const connectionIds = connectionsForLedger.map((c) => c.id)

    // Get bank account IDs for these connections
    const { data: bankAccounts, error: accountsError } = await supabase
      .from('bank_accounts')
      .select('id')
      .in('bank_connection_id', connectionIds)

    if (accountsError) {
      console.error('Error fetching bank accounts:', accountsError)
    }

    const bankAccountIds = bankAccounts?.map((a) => a.id) || []

    // Get transactions for the specified date range (prioritize date range)
    const { data: transactions, error: transactionsError } = await supabase
      .from('transactions')
      .select(
        `
        *,
        bank_accounts!inner (
          name,
          type
        )
      `
      )
      .in('bank_account_id', bankAccountIds)
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: false })

    if (transactionsError) {
      console.error('Error fetching transactions:', transactionsError)
      return NextResponse.json({ error: 'Failed to fetch transactions' }, { status: 500 })
    }

    const transactionsToAnalyze = collapseLedgerDuplicates(transactions || [])

    // Calculate last 30 days for actuals summary
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
    const thirtyDaysAgoStr = thirtyDaysAgo.toISOString().split('T')[0]
    const todayStr = new Date().toISOString().split('T')[0]

    // Get transactions for last 30 days for actuals summary
    const { data: last30DaysTransactions, error: last30DaysError } = await supabase
      .from('transactions')
      .select(
        `
        *,
        bank_accounts!inner (
          name,
          type
        )
      `
      )
      .in('bank_account_id', bankAccountIds)
      .gte('date', thirtyDaysAgoStr)
      .lte('date', todayStr)
      .order('date', { ascending: false })

    if (last30DaysError) {
      console.error('Error fetching last 30 days transactions:', last30DaysError)
    }

    const last30DaysRows = collapseLedgerDuplicates(last30DaysTransactions || [])
    const last30DayIds = last30DaysRows.map((t: any) => t.id)
    const analysisIds = transactionsToAnalyze.map((t: any) => t.id)
    const overrideIds = [...new Set([...last30DayIds, ...analysisIds])]

    const [{ data: transactionRules }, overridesResult] = await Promise.all([
      supabase.from('transaction_rules').select('*').eq('user_id', user.id).eq('is_active', true),
      overrideIds.length
        ? supabase
            .from('transaction_type_overrides')
            .select('transaction_id, type_override, amount_override')
            .eq('user_id', user.id)
            .in('transaction_id', overrideIds)
        : Promise.resolve({ data: [] as any[] }),
    ])

    const overrideMap = new Map<
      string,
      { type_override: 'income' | 'expense' | 'transfer' | null; amount_override: number | null }
    >()
    for (const row of overridesResult.data || []) {
      overrideMap.set(row.transaction_id, {
        type_override: row.type_override ?? null,
        amount_override: row.amount_override ?? null,
      })
    }

    const last30DaysWithOverrides = last30DaysRows.map((t: any) => {
      const override = overrideMap.get(t.id)
      return {
        ...t,
        type_override: override?.type_override ?? null,
        amount_override: override?.amount_override ?? null,
      }
    })

    const analysisTransactionsWithOverrides = transactionsToAnalyze.map((t: any) => {
      const override = overrideMap.get(t.id)
      return {
        ...t,
        type_override: override?.type_override ?? null,
        amount_override: override?.amount_override ?? null,
      }
    })

    // Fetch dashboard data: tasks, habits, strategies (goals)
    const [tasksResult, habitsResult, strategiesResult] = await Promise.all([
      supabase.from('tasks').select('*').eq('user_id', user.id).eq('status', 'pending'),
      supabase.from('daily_habits').select('*').eq('user_id', user.id).eq('is_active', true),
      supabase.from('goals').select('*').eq('user_id', user.id).eq('status', 'active'),
    ])

    const tasks = tasksResult.data || []
    const habits = habitsResult.data || []
    const strategies = strategiesResult.data || []

    if (!transactionsToAnalyze || transactionsToAnalyze.length === 0) {
      return NextResponse.json({
        success: true,
        analysis: normalizeBudgetAnalysis(null, {
          emptyMessage: 'No transactions found. Please sync your bank accounts first.',
        }),
        spending_summary: {
          total_income: 0,
          total_expenses: 0,
          net_savings: 0,
          top_categories: [],
          transaction_count: 0,
        },
      })
    }

    // Fetch focus enhancer app usage data to identify app subscriptions
    const { data: focusAnalyses, error: focusError } = await supabase
      .from('focus_analyses')
      .select('app_usage_data')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)

    if (focusError) {
      console.error('Error fetching focus analyses:', focusError)
    }

    let appSubscriptions: string[] = []
    if (focusAnalyses && focusAnalyses.length > 0 && focusAnalyses[0].app_usage_data) {
      // Extract app names from app_usage_data JSONB
      try {
        const appData = focusAnalyses[0].app_usage_data as any
        if (Array.isArray(appData)) {
          appSubscriptions = appData
            .map((app: any) => app.name || app.app_name || '')
            .filter(Boolean)
        } else if (typeof appData === 'object') {
          appSubscriptions = Object.keys(appData).filter(Boolean)
        }
      } catch (e) {
        console.error('Error parsing app usage data:', e)
      }
    }

    // Get user's budget categories
    const { error: categoriesError } = await supabase
      .from('budget_categories')
      .select('*')
      .eq('user_id', user.id)

    if (categoriesError) {
      console.error('Error fetching categories:', categoriesError)
    }

    const analysisRules = (transactionRules || []).map((rule: any) => ({
      keyword: rule.keyword,
      transaction_type: rule.transaction_type,
      is_active: rule.is_active,
    }))

    const ledgerEvidence = buildBudgetAnalysisEvidence({
      transactions: analysisTransactionsWithOverrides,
      rules: analysisRules,
      startDate,
      endDate,
      expectedExpenseCategories: expectedExpenses.map((exp: any) => String(exp.category || '')),
      appSubscriptions,
    })

    const totalIncome = ledgerEvidence.incomeTotal
    const totalExpenses = ledgerEvidence.expenseTotal
    const netSavings = ledgerEvidence.netProfit
    const topCategories = ledgerEvidence.topCategories
    const totalIncomingP2P = ledgerEvidence.p2p.incomingTotal
    const incomingP2P = ledgerEvidence.p2p.incomingSamples
    const subscriptionTransactions = ledgerEvidence.subscriptions
    const missingSubscriptions = ledgerEvidence.missingSubscriptions
    const estimatedFoodWaste = ledgerEvidence.waste.foodWaste.estimated_waste
    const totalGrocerySpending = ledgerEvidence.waste.foodWaste.grocery_spending

    // Process transaction data for AI analysis
    // User-verified date ranges: omit redundant per-transaction prompt lines when fingerprint still matches
    const txIdsOmittedFromAiSample = new Set<string>()
    const verifiedPeriodsApplied: {
      start_date: string
      end_date: string
      transaction_count: number
    }[] = []
    let verifiedPeriodsPromptBlock = ''

    const { data: savedVerifiedPeriods, error: verifiedFetchError } = await supabase
      .from('budget_verified_transaction_periods')
      .select('*')
      .eq('user_id', user.id)
      .lte('start_date', endDate)
      .gte('end_date', startDate)

    if (!verifiedFetchError && savedVerifiedPeriods?.length) {
      const blocks: string[] = []
      for (const period of savedVerifiedPeriods) {
        const txsInPeriod = transactionsToAnalyze.filter(
          (t: any) => t.date >= period.start_date && t.date <= period.end_date
        )
        if (txsInPeriod.length === 0) continue
        const fp = fingerprintTransactionSet(
          txsInPeriod.map((t: any) => ({
            id: t.id,
            date: t.date,
            amount: t.amount,
            name: t.name,
            updated_at: t.updated_at,
          }))
        )
        if (fp !== period.content_fingerprint) continue
        for (const t of txsInPeriod) {
          txIdsOmittedFromAiSample.add(t.id)
        }
        verifiedPeriodsApplied.push({
          start_date: period.start_date,
          end_date: period.end_date,
          transaction_count: txsInPeriod.length,
        })
        blocks.push(
          `Period ${period.start_date} to ${period.end_date} (${txsInPeriod.length} tx, user-verified snapshot):\n${JSON.stringify(period.summary_json, null, 2)}`
        )
      }
      if (blocks.length > 0) {
        verifiedPeriodsPromptBlock = `
=== USER-VERIFIED PERIOD SUMMARIES ===
The user explicitly saved these periods as "correct" after reviewing transactions. For dates within each period below, use these summaries as ground truth for totals and category rollups; do not contradict them. Classified merchant rollups for the full range still appear in LEDGER EVIDENCE.

${blocks.join('\n\n')}
`
      }
    }

    // Calculate expected monthly income/expenses
    const calculateMonthlyAmount = (item: any) => {
      if (item.frequency === 'weekly') return item.amount * 4.33
      if (item.frequency === 'biweekly') return item.amount * 2.17
      if (item.frequency === 'monthly') return item.amount
      if (item.frequency === 'quarterly') return item.amount / 3
      if (item.frequency === 'annually') return item.amount / 12
      return 0
    }

    const totalExpectedMonthlyIncome = expectedIncome.reduce(
      (sum, inc) => sum + calculateMonthlyAmount(inc),
      0
    )
    const totalExpectedMonthlyExpenses = expectedExpenses.reduce(
      (sum, exp) => sum + calculateMonthlyAmount(exp),
      0
    )

    // Calculate 30-day actuals by matching transactions to expected income/expense categories
    const expectedIncomeLines = expectedIncome.map((inc: any) => ({
      category: inc.category,
      amount: Number(inc.amount) || 0,
      frequency: inc.frequency || 'monthly',
    }))
    const expectedExpenseLines = expectedExpenses.map((exp: any) => ({
      category: exp.category,
      amount: Number(exp.amount) || 0,
      frequency: exp.frequency || 'monthly',
    }))

    const thirtyDayActualsResult = computeExpectedCategoryActuals(
      last30DaysWithOverrides,
      expectedIncomeLines,
      expectedExpenseLines,
      (transactionRules || []).map((rule: any) => ({
        keyword: rule.keyword,
        transaction_type: rule.transaction_type,
        is_active: rule.is_active,
      }))
    )

    const thirtyDayActuals = {
      income: thirtyDayActualsResult.income,
      expenses: thirtyDayActualsResult.expenses,
      stats: thirtyDayActualsResult.stats,
    }

    // Validate actuals — duplicate totals across categories indicate a matching bug
    if (thirtyDayActuals.income.length > 1) {
      const incomeActuals = thirtyDayActuals.income.map((e) => e.actual).filter((v) => v > 0)
      if (incomeActuals.length > 1 && new Set(incomeActuals).size === 1) {
        console.warn(
          'WARNING: All non-zero income categories share the same actual value. Check categorization logic.'
        )
      }
    }
    if (thirtyDayActuals.expenses.length > 1) {
      const expenseActuals = thirtyDayActuals.expenses.map((e) => e.actual).filter((v) => v > 0)
      if (expenseActuals.length > 1 && new Set(expenseActuals).size === 1) {
        console.warn(
          'WARNING: All non-zero expense categories share the same actual value. Check categorization logic.'
        )
      }
    }

    // Filter relevant goals for income/business/budget
    const relevantGoals = (goals || []).filter(
      (g: any) =>
        g.title?.toLowerCase().includes('income') ||
        g.title?.toLowerCase().includes('business') ||
        g.title?.toLowerCase().includes('side') ||
        g.title?.toLowerCase().includes('revenue') ||
        g.title?.toLowerCase().includes('budget') ||
        g.title?.toLowerCase().includes('spending') ||
        g.description?.toLowerCase().includes('income') ||
        g.description?.toLowerCase().includes('business') ||
        g.target_unit?.toLowerCase().includes('dollar')
    )

    const prompt = `
You are sitting with this person as their CPA, financial advisor, and expert business advisor. Review the classified ledger like a close. Do not invert Plaid signs. Do not invent merchants or totals. Cite dates, payers, and vendors from the evidence. Advise on three outcomes at once: protect cash and savings, grow income, and raise profitability.

=== ANALYSIS DATE RANGE ===
Analysis Period: ${startDate} to ${endDate} (${ledgerEvidence.periodDays} days)
Total transactions classified: ${ledgerEvidence.transactionCount}
${verifiedPeriodsPromptBlock}
${formatAnalysisEvidenceForPrompt(ledgerEvidence)}

=== EXPECTED INCOME & EXPENSES (user-stated plan) ===
Expected Monthly Income: $${totalExpectedMonthlyIncome.toFixed(2)}
Expected Income Sources:
${expectedIncome.map((inc: any) => `- ${inc.category}: $${inc.amount} (${inc.frequency})`).join('\n') || 'None defined'}

Expected Monthly Expenses: $${totalExpectedMonthlyExpenses.toFixed(2)}
Expected Expense Categories:
${expectedExpenses.map((exp: any) => `- ${exp.category}: $${exp.amount} (${exp.frequency})`).join('\n') || 'None defined'}

=== PLAN VS LEDGER (use 30-day run-rate, not raw period totals if the range is not 30 days) ===
Expected monthly income $${totalExpectedMonthlyIncome.toFixed(2)} vs ledger monthly run-rate $${ledgerEvidence.monthlyIncomeRunRate.toFixed(2)}
Expected monthly expenses $${totalExpectedMonthlyExpenses.toFixed(2)} vs ledger monthly run-rate $${ledgerEvidence.monthlyExpenseRunRate.toFixed(2)}
Period net profit ${ledgerEvidence.netProfit >= 0 ? '+' : ''}$${ledgerEvidence.netProfit.toFixed(2)}; monthly net run-rate ${ledgerEvidence.monthlyNetRunRate >= 0 ? '+' : ''}$${ledgerEvidence.monthlyNetRunRate.toFixed(2)}

=== POTENTIAL SIDE BUSINESS / P2P REVENUE ===
Incoming Venmo/PayPal/Zelle classified as income: $${totalIncomingP2P.toFixed(2)} (${incomingP2P.length} transfers)
Outgoing P2P classified as expense: $${ledgerEvidence.p2p.outgoingTotal.toFixed(2)} (${ledgerEvidence.p2p.outgoingCount} transfers)
Incoming samples: ${
      incomingP2P
        .slice(0, 5)
        .map((t) => `${t.date} ${t.name}: $${t.amount.toFixed(2)}`)
        .join(', ') || 'None'
    }

=== APP SUBSCRIPTIONS (from Focus Enhancer module) ===
Apps detected: ${appSubscriptions.join(', ') || 'None'}
Subscription transactions found: ${subscriptionTransactions.length}
Total subscription spending: $${ledgerEvidence.subscriptionTotal.toFixed(2)}
Subscriptions NOT in expected expenses: ${missingSubscriptions.length > 0 ? missingSubscriptions.map((s) => `${s.name}: $${s.amount.toFixed(2)}`).join(', ') : 'None identified'}

=== USER DASHBOARD DATA ===
Active Goals/Strategies (${strategies.length}):
${strategies.map((g: any) => `- ${g.title}: ${g.description || 'No description'} (${g.goal_type || 'N/A'}, Target: ${g.target_value ? `${g.target_unit === 'dollars' ? '$' : ''}${g.target_value}` : 'No target'})`).join('\n') || 'No goals found'}

Active Tasks (${tasks.length}):
${
  tasks
    .slice(0, 20)
    .map((t: any) => `- ${t.title}: ${t.description || 'No description'}`)
    .join('\n') || 'No tasks found'
}
${tasks.length > 20 ? `... and ${tasks.length - 20} more tasks` : ''}

Daily Habits (${habits.length}):
${habits.map((h: any) => `- ${h.title || h.name}: ${h.description || 'No description'}`).join('\n') || 'No habits found'}

=== 30-DAY ACTUALS SUMMARY ===
Last 30 Days Income Actuals (${thirtyDaysAgoStr} to ${todayStr}):
${
  thirtyDayActuals.income
    .map((a) => {
      const percentageDiff = a.expected > 0 ? (a.difference / a.expected) * 100 : 0
      const transactionList =
        a.transactions.length > 0
          ? `\n  Transactions (${a.transactions.length}): ${a.transactions
              .slice(0, 10)
              .map((t) => `${t.date}: ${t.name} $${t.amount.toFixed(2)}`)
              .join(
                ', '
              )}${a.transactions.length > 10 ? ` ... and ${a.transactions.length - 10} more` : ''}`
          : ''
      return `- ${a.category}: Expected $${a.expected.toFixed(2)}/month, Actual $${a.actual.toFixed(2)}, Difference: $${a.difference.toFixed(2)} (${percentageDiff.toFixed(1)}%)${transactionList}`
    })
    .join('\n') || 'No income categories'
}

Last 30 Days Expense Actuals:
${
  thirtyDayActuals.expenses
    .map((a) => {
      const percentageDiff = a.expected > 0 ? (a.difference / a.expected) * 100 : 0
      const transactionList =
        a.transactions.length > 0
          ? `\n  Transactions (${a.transactions.length}): ${a.transactions
              .slice(0, 10)
              .map((t) => `${t.date}: ${t.name} $${t.amount.toFixed(2)}`)
              .join(
                ', '
              )}${a.transactions.length > 10 ? ` ... and ${a.transactions.length - 10} more` : ''}`
          : ''
      return `- ${a.category}: Expected $${a.expected.toFixed(2)}/month, Actual $${a.actual.toFixed(2)}, Difference: $${a.difference.toFixed(2)} (${percentageDiff.toFixed(1)}%)${transactionList}`
    })
    .join('\n') || 'No expense categories'
}

IMPORTANT: If multiple expense categories show identical actual amounts, this indicates a data processing error. Do NOT report these as real spending discrepancies. Instead, note that the category matching logic needs review. Each expense category should have distinct actual spending values based on transaction categorization.

ANALYSIS TYPE: ${analysis_type}

Write the analysis as a closed-door advisory review:

1. CASH FLOW & PROFITABILITY: Treat the period like a mini P&L. Say whether they ran a surplus or deficit, what the margin implies, and whether the mix is household, business, or mixed.
2. CPA / BOOKKEEPING NOTES: Flag mixed personal/business spend, untracked income, transfers that distort profit, missing expected categories, and tax-planning observations. Do not present this as formal tax advice.
3. ACCOUNTABILITY QUESTIONS: Ask specific questions about spending or income that does not match the plan (especially gaps >20%). For any such question you MUST include the contributing transactions (date, name, amount) from the ledger evidence or 30-day actuals.
4. SAVINGS: Name the leak, the monthly dollar impact, and what to cut or renegotiate first. Prefer merchant-level advice over generic "spend less."
5. PROFITABILITY: Separate waste from investment. Recommend cuts, repricing, packaging, or operational changes that raise net profit. If incoming P2P looks like unbilled work, say how to productize it.
6. GROWTH STRATEGY: Give income plays and a 90-day sequence that compounds savings into growth — new offers, better collections, higher-value clients, or redeploying cut spend into revenue-producing activity.
7. GOAL / DASHBOARD ALIGNMENT: Recommend goal, task, or habit updates that match the ledger.
8. MODULE RECOMMENDATIONS: Grocery Store Optimizer for dining/grocery leak; Focus Enhancer for subscription sprawl; Life Coach when expected vs actual is off by >20%.
9. FINANCIAL HEALTH + NEXT ACTIONS: Score honestly. Every action needs a dollar impact and a timeline.

Format your response as JSON with this structure:
{
  "spending_patterns": {
    "trends": ["List of spending trends identified"],
    "unusual_spending": ["Any unusual or concerning spending patterns"],
    "seasonal_patterns": ["Any seasonal or cyclical patterns"],
    "discrepancies": {
      "expected_vs_actual_income": "Comparison and analysis",
      "expected_vs_actual_expenses": "Comparison and analysis",
      "missing_categories": ["Categories in transactions but not in expected expenses"],
      "unexpected_income": ["Income sources not in expected income"]
    }
  },
  "accountability_questions": [
    {
      "question": "Specific question about spending habits",
      "category": "Category this relates to",
      "context": "Why this question matters",
      "transactions": [
        {
          "date": "YYYY-MM-DD",
          "name": "Merchant/Transaction name",
          "amount": 0.00
        }
      ]
    }
  ],
  "side_business_analysis": {
    "potential_income": ${totalIncomingP2P},
    "transfers_analysis": "Analysis of P2P transfers and whether they represent business income",
    "recommendations": [
      "Specific recommendations for tracking side business income",
      "Suggestions for connecting to business goals"
    ],
    "questions": [
      "Questions about whether incoming transfers represent business income"
    ]
  },
  "subscription_analysis": {
    "total_subscription_spending": ${ledgerEvidence.subscriptionTotal},
    "unaccounted_subscriptions": ${JSON.stringify(missingSubscriptions.slice(0, 10))},
    "recommendations": [
      "Specific recommendations for subscription management",
      "Suggestions for consolidation or elimination"
    ]
  },
  "goal_alignment": {
    "connected_goals": ${JSON.stringify(relevantGoals.map((g: any) => ({ title: g.title, description: g.description })))},
    "income_goal_coaching": [
      "Coaching on achieving new income goals related to side business or new business launch"
    ],
    "budget_reduction_coaching": [
      "Coaching on reducing spending to align with budget reduction goals"
    ],
    "business_launch_recommendations": [
      "Strategic recommendations for launching new business",
      "Marketing/advertising spending guidance",
      "Investment recommendations for business growth"
    ]
  },
  "waste_area_analysis": {
    "frequently_eating_out": {
      "total": ${ledgerEvidence.waste.frequentlyEatingOut.total},
      "transaction_count": ${ledgerEvidence.waste.frequentlyEatingOut.transaction_count},
      "recommendations": ["Specific recommendations for reducing dining out costs"]
    },
    "impulse_online_buying": {
      "total": ${ledgerEvidence.waste.impulseOnlineBuying.total},
      "transaction_count": ${ledgerEvidence.waste.impulseOnlineBuying.transaction_count},
      "recommendations": ["Specific recommendations for reducing impulse purchases"]
    },
    "unused_memberships_subscriptions": {
      "total": ${ledgerEvidence.waste.unusedMembershipsSubscriptions.total},
      "transaction_count": ${ledgerEvidence.waste.unusedMembershipsSubscriptions.transaction_count},
      "recommendations": ["Specific recommendations for canceling unused subscriptions"]
    },
    "convenience_foods_drinks": {
      "total": ${ledgerEvidence.waste.convenienceFoodsDrinks.total},
      "transaction_count": ${ledgerEvidence.waste.convenienceFoodsDrinks.transaction_count},
      "recommendations": ["Specific recommendations for reducing convenience food spending"]
    },
    "food_waste": {
      "total": ${estimatedFoodWaste},
      "grocery_spending": ${totalGrocerySpending},
      "transaction_count": ${ledgerEvidence.waste.foodWaste.transaction_count},
      "note": "Estimated as 25% of grocery spending",
      "recommendations": ["Specific recommendations for reducing food waste through meal planning"]
    },
    "total_waste_spending": ${ledgerEvidence.waste.totalWasteSpending}
  },
  "savings_opportunities": [
    {
      "category": "Category name",
      "current_spending": 500.00,
      "potential_savings": 150.00,
      "savings_percentage": 30,
      "recommendation": "Specific recommendation for this category",
      "connection_to_goals": "How this connects to user's goals"
    }
  ],
  "budget_recommendations": {
    "income_allocation": {
      "needs": 50,
      "wants": 30,
      "savings": 20
    },
    "category_budgets": [
      {
        "category": "Category name",
        "recommended_amount": 500.00,
        "current_spending": 600.00,
        "adjustment": -100.00,
        "reasoning": "Why this adjustment is recommended",
        "goal_alignment": "How this aligns with user's goals"
      }
    ],
    "expected_income_updates": [
      {
        "suggestion": "Should add [income source] to expected income",
        "reasoning": "Why this should be added",
        "estimated_amount": 500.00
      }
    ],
    "expected_expense_updates": [
      {
        "suggestion": "Should add [expense category] to expected expenses",
        "reasoning": "Why this should be added",
        "estimated_amount": 100.00
      },
      {
        "suggestion": "Should reduce [expense category]",
        "reasoning": "Why this should be reduced",
        "current_amount": 200.00,
        "recommended_amount": 150.00
      }
    ]
  },
  "financial_health": {
    "score": 75,
    "assessment": "Overall financial health assessment",
    "strengths": ["List of financial strengths"],
    "concerns": ["List of areas of concern"],
    "goal_progress": "How current spending/income aligns with goals"
  },
  "actionable_insights": [
    {
      "priority": "high/medium/low",
      "action": "Specific action to take",
      "impact": "Expected impact of this action",
      "timeline": "When to implement this action",
      "connected_goal": "Which goal this supports (if any)"
    }
  ],
  "monthly_budget_suggestion": {
    "total_income": ${totalExpectedMonthlyIncome || ledgerEvidence.monthlyIncomeRunRate},
    "recommended_expenses": ${
      (totalExpectedMonthlyIncome || ledgerEvidence.monthlyIncomeRunRate) * 0.8
    },
    "recommended_savings": ${
      (totalExpectedMonthlyIncome || ledgerEvidence.monthlyIncomeRunRate) * 0.2
    },
    "breakdown": "Detailed breakdown of recommended budget"
  },
  "cross_module_insights": [
    "Insights that connect budget data to other modules (like focus enhancer subscriptions)"
  ],
  "module_recommendations": [
    {
      "module": "module_name",
      "reason": "Why this module is recommended",
      "specific_issue": "The specific financial pattern or problem this addresses",
      "expected_benefit": "What benefit the user will gain"
    }
  ],
  "dashboard_update_recommendations": [
    {
      "type": "goal|task|habit",
      "action": "add|modify|remove",
      "title": "Title of the item",
      "description": "Description or reasoning",
      "reasoning": "Why this dashboard update is recommended based on financial analysis"
    }
  ],
  "cash_flow_brief": {
    "period_verdict": "One-sentence CPA close: surplus/deficit and what drove it",
    "net_profit_commentary": "Explain net profit using classified income minus expenses; ignore transfers",
    "margin_commentary": "What the profit margin says about sustainability and pricing power",
    "liquidity_notes": ["Cash timing, concentration, or reserve observations"]
  },
  "cpa_insights": {
    "bookkeeping_notes": ["Ledger hygiene, mixed personal/business, missing categories"],
    "tax_planning_notes": ["Planning observations only — not formal tax advice"],
    "risk_flags": ["Vendor concentration, untracked income, thin margin, etc."]
  },
  "profitability_opportunities": [
    {
      "title": "Named opportunity",
      "type": "cut_cost|raise_income|repricing|reallocate|operational",
      "estimated_monthly_impact": 0.00,
      "evidence": "Merchant, amount, and count from the ledger",
      "recommendation": "What a business advisor would have them do this month",
      "confidence": "high|medium|low"
    }
  ],
  "growth_strategy": {
    "summary": "How to convert savings and existing demand into higher profit",
    "income_plays": ["Specific ways to increase revenue from the evidence"],
    "investment_vs_waste": ["Which spend is an investment vs a leak"],
    "next_90_days": ["Sequenced moves for the next quarter"]
  },
  "thirty_day_actuals": {
    "income_actuals": ${JSON.stringify(
      thirtyDayActuals.income.map((a: any) => ({
        category: a.category,
        expected: a.expected,
        actual: a.actual,
        difference: a.difference,
        percentage_difference: a.expected > 0 ? (a.difference / a.expected) * 100 : 0,
      }))
    )},
    "expense_actuals": ${JSON.stringify(
      thirtyDayActuals.expenses.map((a: any) => ({
        category: a.category,
        expected: a.expected,
        actual: a.actual,
        difference: a.difference,
        percentage_difference: a.expected > 0 ? (a.difference / a.expected) * 100 : 0,
      }))
    )}
  }
}

IMPORTANT INSTRUCTIONS:
- Ground every claim in LEDGER EVIDENCE or 30-day actuals. Cite merchant, date, and amount.
- Do not treat transfers as profit or loss. Do not invert income and expenses.
- Speak like a CPA in the close, a financial advisor on savings and risk, and a business advisor on growth and margin.
- Savings without a profitability or growth use is incomplete. Say where the recovered cash should go.
- CPA notes are planning observations, not tax, legal, or investment advice.
- For any discrepancy >20% or any accountability question, include the transactions array with date, name, and amount.
- Prefer 4-8 profitability opportunities with real monthly dollar impact over generic advice.

Return JSON only.
`

    // Use AI to analyze the budget data with enhanced coaching capabilities
    const analyzeStartMs = Date.now()
    const analyzeModelId = resolveOpenAIModelId()
    const generateResult = await generateText({
      model: defaultOpenaiModel(),
      messages: [
        {
          role: 'system',
          content:
            'You are a practicing CPA, fiduciary-minded financial advisor, and expert business advisor. You close the books from classified bank transactions, then advise on savings, cash flow, and how to increase profitability. You never invent numbers. You cite merchants, dates, and amounts. You do not give formal tax, legal, or investment advice. You return valid JSON only.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
    })
    const analysis = generateResult.text

    const aiUsage = normalizeUsageFromVercelAI(generateResult)
    void logAfterVercelSdkCall({
      startMs: analyzeStartMs,
      userId: user.id,
      module: 'budget_advisor',
      action: 'analyze_budget',
      route: '/api/budget/analyze',
      model: analyzeModelId,
      description: 'Comprehensive budget AI analysis',
      result: generateResult,
    }).catch((e) => console.error('budget analyze usage log', e))

    let earliest_transaction_date: string | null = null
    let latest_transaction_date: string | null = null
    if (transactionsToAnalyze.length > 0) {
      const sortedDates = transactionsToAnalyze.map((t: any) => String(t.date)).sort()
      earliest_transaction_date = sortedDates[0]
      latest_transaction_date = sortedDates[sortedDates.length - 1]
    }

    const wasteAreaAnalysisFallback = {
      frequently_eating_out: {
        total: ledgerEvidence.waste.frequentlyEatingOut.total,
        transaction_count: ledgerEvidence.waste.frequentlyEatingOut.transaction_count,
        recommendations: ['Review dining-out merchants in the ledger and set a weekly cap.'],
      },
      impulse_online_buying: {
        total: ledgerEvidence.waste.impulseOnlineBuying.total,
        transaction_count: ledgerEvidence.waste.impulseOnlineBuying.transaction_count,
        recommendations: ['Review repeat online merchants and pause one-click buying for 30 days.'],
      },
      unused_memberships_subscriptions: {
        total: ledgerEvidence.waste.unusedMembershipsSubscriptions.total,
        transaction_count: ledgerEvidence.waste.unusedMembershipsSubscriptions.transaction_count,
        recommendations: ['Cancel or downgrade unused memberships after a 10-minute audit.'],
      },
      convenience_foods_drinks: {
        total: ledgerEvidence.waste.convenienceFoodsDrinks.total,
        transaction_count: ledgerEvidence.waste.convenienceFoodsDrinks.transaction_count,
        recommendations: ['Replace convenience-store runs with a planned grocery list.'],
      },
      food_waste: {
        total: estimatedFoodWaste,
        grocery_spending: totalGrocerySpending,
        transaction_count: ledgerEvidence.waste.foodWaste.transaction_count,
        note: 'Estimated as 25% of grocery spending',
        recommendations: ['Meal-plan from the grocery merchants already on the ledger.'],
      },
      total_waste_spending: ledgerEvidence.waste.totalWasteSpending,
    }

    const parsedAnalysis = normalizeBudgetAnalysis(parseBudgetAnalysisText(analysis), {
      rawText: analysis,
      totalExpenses,
      totalIncome,
      totalExpectedMonthlyIncome,
      totalIncomingP2P,
      missingSubscriptions,
      subscriptionTotal: ledgerEvidence.subscriptionTotal,
      relevantGoals: relevantGoals.map((g: any) => ({
        title: g.title,
        description: g.description,
      })),
      wasteAreaAnalysis: wasteAreaAnalysisFallback,
      thirtyDayActuals: {
        income_actuals: thirtyDayActuals.income.map((a: any) => ({
          category: a.category,
          expected: a.expected,
          actual: a.actual,
          difference: a.difference,
          percentage_difference: a.expected > 0 ? (a.difference / a.expected) * 100 : 0,
        })),
        expense_actuals: thirtyDayActuals.expenses.map((a: any) => ({
          category: a.category,
          expected: a.expected,
          actual: a.actual,
          difference: a.difference,
          percentage_difference: a.expected > 0 ? (a.difference / a.expected) * 100 : 0,
        })),
        categorization_stats: thirtyDayActuals.stats,
      },
    })

    // Store insights in database
    const insightsToInsert = [
      {
        user_id: user.id,
        insight_type: 'spending_analysis',
        title: 'Spending Pattern Analysis',
        description: `Analysis of spending patterns from ${startDate} to ${endDate}`,
        data: {
          analysis_type,
          date_range: { start_date: startDate, end_date: endDate },
          transaction_count: transactions.length,
          spending_summary: {
            total_income: totalIncome,
            total_expenses: totalExpenses,
            net_savings: netSavings,
            top_categories: topCategories,
          },
        },
        priority: 'high',
      },
    ]

    await supabase.from('budget_insights').insert(insightsToInsert)

    // Store accountability questions in database
    if (
      parsedAnalysis.accountability_questions &&
      parsedAnalysis.accountability_questions.length > 0
    ) {
      const questionsToInsert = parsedAnalysis.accountability_questions.map((q: any) => ({
        user_id: user.id,
        question: q.question,
        category: q.category,
        context: q.context || null,
        transactions: q.transactions || null,
        status: 'pending',
      }))

      await supabase.from('accountability_questions').insert(questionsToInsert)
    }

    return NextResponse.json({
      success: true,
      analysis: parsedAnalysis,
      spending_summary: {
        total_income: totalIncome,
        total_expenses: totalExpenses,
        net_savings: netSavings,
        top_categories: topCategories,
        transaction_count: transactionsToAnalyze.length,
        expected_monthly_income: totalExpectedMonthlyIncome,
        expected_monthly_expenses: totalExpectedMonthlyExpenses,
        p2p_incoming: totalIncomingP2P,
        subscription_spending: ledgerEvidence.subscriptionTotal,
        monthly_income_run_rate: ledgerEvidence.monthlyIncomeRunRate,
        monthly_expense_run_rate: ledgerEvidence.monthlyExpenseRunRate,
        profit_margin_pct: ledgerEvidence.profitMarginPct,
      },
      date_range: { start_date: startDate, end_date: endDate },
      goals_count: relevantGoals.length,
      verified_periods_applied: verifiedPeriodsApplied,
      ai_prompt_transactions_omitted_count: txIdsOmittedFromAiSample.size,
      analysis_scope: {
        requested_start_date: startDate,
        requested_end_date: endDate,
        transactions_analyzed_count: transactionsToAnalyze.length,
        earliest_transaction_date,
        latest_transaction_date,
      },
      ai_usage: {
        model: analyzeModelId,
        input_tokens: aiUsage.inputTokens,
        output_tokens: aiUsage.outputTokens,
        total_tokens: aiUsage.totalTokens,
        cached_input_tokens: aiUsage.cachedInputTokens,
      },
    })
  } catch (error) {
    console.error('Error in budget analysis:', error)

    // Check if it's an OpenAI API error
    if (error instanceof Error && error.message.includes('API key')) {
      return NextResponse.json(
        {
          error: 'OpenAI API key not configured or invalid',
          details: 'Please check your OpenAI API key in the environment variables',
        },
        { status: 500 }
      )
    }

    return NextResponse.json(
      {
        error: 'Failed to analyze budget',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
