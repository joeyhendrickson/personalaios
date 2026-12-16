'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import Link from 'next/link'
import { ConnectBankButton } from '@/components/modules/budget-optimizer/connect-bank-button'
import { NetWorthOverTimeChart } from '@/components/modules/budget-optimizer/NetWorthOverTimeChart'
import {
  ArrowLeft,
  DollarSign,
  TrendingUp,
  TrendingDown,
  PieChart,
  BarChart3,
  CreditCard,
  Building2,
  Plus,
  Trash2,
  RefreshCw,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle,
  Check,
  Calendar,
  Target,
  PiggyBank,
  Settings,
  Download,
  Upload,
  Brain,
  Star,
  Activity,
  Zap,
  Edit,
  X,
  Save,
  MessageCircle,
  Send,
  ChevronDown,
  ChevronUp,
  Loader2,
  Minus,
  Flag,
  Copy,
  FileText,
} from 'lucide-react'
import { findDuplicateTransactions } from '@/lib/budget/find-duplicate-transactions'
import { collapseLedgerDuplicates } from '@/lib/budget/collapse-ledger-duplicates'
import { ledgerDisplayAmount } from '@/lib/budget/ledger-display'
import {
  classifyTransactionForLedger,
  summarizeLedgerTransactions,
} from '@/lib/budget/ledger-period-summary'
import {
  normalizeBudgetAnalysis,
  type NormalizedBudgetAnalysis,
} from '@/lib/budget/normalize-budget-analysis'
import {
  netWorthChangeForPeriod,
  parseNetWorthPeriodChange,
  type NetWorthPeriodChange,
} from '@/lib/budget/net-worth-period-change'
import { AnalysisHealthSection } from '@/components/modules/budget-optimizer/AnalysisHealthSection'
import { TaxAdvisorTab } from '@/components/modules/budget-optimizer/TaxAdvisorTab'
import {
  WeeklyCashFlow,
  type CashFlowReview,
} from '@/components/modules/budget-optimizer/WeeklyCashFlow'
import { loadCashFlowLedger } from '@/lib/budget/load-cash-flow-ledger'
import { formatCashFlowRange } from '@/lib/budget/weekly-cash-flow'

interface BankConnection {
  id: string
  institution_name: string
  status: string
  created_at: string
  last_sync_at: string
  bank_accounts: BankAccount[]
}

interface BankAccount {
  id: string
  account_id: string
  name: string
  official_name: string
  type: string
  subtype: string
  mask: string
  current_balance: number
  available_balance: number
  iso_currency_code: string
}

interface ManualAccount {
  id: string
  institution_name: string
  account_name: string | null
  account_type: 'investment' | 'loan' | 'asset' | 'other'
  amount: number
  notes: string | null
  created_at: string
  updated_at: string
}

interface ExpectedIncome {
  id: string
  category: string
  amount: number
  frequency: 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annually' | 'one-time'
  notes: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

interface ExpectedExpense {
  id: string
  category: string
  amount: number
  frequency: 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annually' | 'one-time'
  notes: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

interface PotentialItem {
  id: string
  category: string
  amount: number
  months_out: 1 | 2 | 3
  notes: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

type BudgetFrequency = ExpectedIncome['frequency']

function budgetMonthlyEquivalent(amount: number, frequency: BudgetFrequency): number {
  switch (frequency) {
    case 'weekly':
      return amount * 4.33
    case 'biweekly':
      return amount * 2.17
    case 'monthly':
      return amount
    case 'quarterly':
      return amount / 3
    case 'annually':
      return amount / 12
    case 'one-time':
      return amount
    default:
      return 0
  }
}

function sumActiveMonthlyIncome(items: ExpectedIncome[]): number {
  return items
    .filter((item) => item.is_active)
    .reduce((sum, item) => sum + budgetMonthlyEquivalent(item.amount, item.frequency), 0)
}

function sumActiveMonthlyExpenses(items: ExpectedExpense[]): number {
  return items
    .filter((item) => item.is_active)
    .reduce((sum, item) => sum + budgetMonthlyEquivalent(item.amount, item.frequency), 0)
}

function sumActivePotential(items: PotentialItem[]): number {
  return items.filter((item) => item.is_active).reduce((sum, item) => sum + item.amount, 0)
}

interface Transaction {
  id: string
  transaction_id: string
  bank_account_id?: string
  amount: number
  source_amount?: number
  ledger_amount?: number
  amount_override?: number | null
  date: string
  name: string
  merchant_name: string
  category: string[]
  pending: boolean
  type_override?: 'income' | 'expense' | 'transfer' | null
  is_flagged?: boolean
  bank_accounts: {
    id?: string
    name: string
    type: string
    official_name?: string | null
    subtype?: string | null
    mask?: string | null
  }
  transaction_categorizations: Array<{
    budget_categories: {
      name: string
      color: string
      icon: string
    }
  }>
}

interface TransactionRule {
  id: string
  keyword: string
  transaction_type: 'income' | 'expense' | 'transfer'
  category_type: 'personal' | 'business'
  is_active: boolean
  created_at: string
  updated_at: string
}

type BudgetAnalysisRunSummary = {
  analysis_scope: {
    requested_start_date: string
    requested_end_date: string
    transactions_analyzed_count: number
    earliest_transaction_date: string | null
    latest_transaction_date: string | null
  }
  ai_usage: {
    model: string
    input_tokens: number | null
    output_tokens: number | null
    total_tokens: number | null
    cached_input_tokens: number | null
  }
  verified_periods_applied: Array<{
    start_date: string
    end_date: string
    transaction_count: number
  }>
  ai_prompt_transactions_omitted_count: number
}

interface SavedBudgetAnalysis {
  id: string
  name: string | null
  analysis_period_start: string
  analysis_period_end: string
  analysis_data: {
    name?: string
    analysis: BudgetAnalysis
    run_summary?: BudgetAnalysisRunSummary | null
    spending_summary?: Record<string, unknown> | null
    period_net_worth?: NetWorthPeriodChange | null
  }
  created_at: string
}

function formatBudgetSaveError(data: { error?: string; details?: unknown }): string {
  const base = data.error || 'Failed to save analysis'
  if (typeof data.details === 'string' && data.details.trim()) {
    return `${base}: ${data.details}`
  }
  return base
}

interface BudgetAnalysis {
  spending_patterns: {
    trends: string[]
    unusual_spending: string[]
    seasonal_patterns: string[]
    discrepancies?: {
      expected_vs_actual_income?: string
      expected_vs_actual_expenses?: string
      missing_categories?: string[]
      unexpected_income?: string[]
    }
  }
  accountability_questions?: Array<{
    question: string
    category: string
    context: string
    transactions?: Array<{
      date: string
      name: string
      amount: number
    }>
  }>
  side_business_analysis?: {
    potential_income: number
    transfers_analysis: string
    recommendations: string[]
    questions: string[]
  }
  subscription_analysis?: {
    total_subscription_spending: number
    unaccounted_subscriptions: Array<{ name: string; amount: number; date: string }>
    recommendations: string[]
  }
  goal_alignment?: {
    connected_goals: Array<{ title: string; description?: string }>
    income_goal_coaching: string[]
    budget_reduction_coaching: string[]
    business_launch_recommendations: string[]
  }
  waste_area_analysis?: {
    frequently_eating_out: {
      total: number
      transaction_count: number
      recommendations: string[]
    }
    impulse_online_buying: {
      total: number
      transaction_count: number
      recommendations: string[]
    }
    unused_memberships_subscriptions: {
      total: number
      transaction_count: number
      recommendations: string[]
    }
    convenience_foods_drinks: {
      total: number
      transaction_count: number
      recommendations: string[]
    }
    food_waste: {
      total: number
      grocery_spending: number
      transaction_count: number
      note?: string
      recommendations: string[]
    }
    total_waste_spending: number
  }
  savings_opportunities: Array<{
    category: string
    current_spending: number
    potential_savings: number
    savings_percentage: number
    recommendation: string
    connection_to_goals?: string
  }>
  budget_recommendations: {
    income_allocation: {
      needs: number
      wants: number
      savings: number
    }
    category_budgets: Array<{
      category: string
      recommended_amount: number
      current_spending: number
      adjustment: number
      reasoning: string
      goal_alignment?: string
    }>
    expected_income_updates?: Array<{
      suggestion: string
      reasoning: string
      estimated_amount: number
    }>
    expected_expense_updates?: Array<{
      suggestion: string
      reasoning: string
      estimated_amount?: number
      current_amount?: number
      recommended_amount?: number
    }>
  }
  financial_health: {
    score: number
    assessment: string
    strengths: string[]
    concerns: string[]
    goal_progress?: string
  }
  actionable_insights: Array<{
    priority: 'high' | 'medium' | 'low'
    action: string
    impact: string
    timeline: string
    connected_goal?: string | null
  }>
  monthly_budget_suggestion: {
    total_income: number
    recommended_expenses: number
    recommended_savings: number
    breakdown: string
  }
  cross_module_insights?: string[]
  module_recommendations?: Array<{
    module: string
    reason: string
    specific_issue: string
    expected_benefit: string
  }>
  dashboard_update_recommendations?: Array<{
    type: 'goal' | 'task' | 'habit'
    action: 'add' | 'modify' | 'remove'
    title: string
    description: string
    reasoning: string
  }>
  thirty_day_actuals?: {
    income_actuals: Array<{
      category: string
      expected: number
      actual: number
      difference: number
      percentage_difference?: number
    }>
    expense_actuals: Array<{
      category: string
      expected: number
      actual: number
      difference: number
      percentage_difference?: number
    }>
    categorization_stats?: {
      incomeTransactions: number
      expenseTransactions: number
      transferTransactions: number
      incomeAssigned: number
      incomeUnassigned: number
      expenseAssigned: number
      expenseUnassigned: number
    }
  }
  cash_flow_brief?: {
    period_verdict: string
    net_profit_commentary: string
    margin_commentary: string
    liquidity_notes: string[]
  }
  cpa_insights?: {
    bookkeeping_notes: string[]
    tax_planning_notes: string[]
    risk_flags: string[]
  }
  profitability_opportunities?: Array<{
    title: string
    type: 'cut_cost' | 'raise_income' | 'repricing' | 'reallocate' | 'operational'
    estimated_monthly_impact: number
    evidence: string
    recommendation: string
    confidence: 'high' | 'medium' | 'low'
  }>
  growth_strategy?: {
    summary: string
    income_plays: string[]
    investment_vs_waste: string[]
    next_90_days: string[]
  }
}

// Accountability Question Card Component with Discussion and Completion
function AccountabilityQuestionCard({
  question,
  index,
  onExpectedExpenseUpdated,
}: {
  question: {
    question: string
    category: string
    context: string
    transactions?: Array<{ date: string; name: string; amount: number }>
  }
  index: number
  onExpectedExpenseUpdated?: () => void
}) {
  const [showDiscussion, setShowDiscussion] = useState(false)
  const [discussionMessages, setDiscussionMessages] = useState<
    Array<{ role: 'user' | 'assistant'; message: string; created_at: string }>
  >([])
  const [discussionInput, setDiscussionInput] = useState('')
  const [isLoadingDiscussion, setIsLoadingDiscussion] = useState(false)
  const [isCompleting, setIsCompleting] = useState(false)
  const [isCompleted, setIsCompleted] = useState(false)
  const [questionId, setQuestionId] = useState<string | null>(null)
  const [showUpdateModal, setShowUpdateModal] = useState(false)
  const [updateAmount, setUpdateAmount] = useState('')
  const [isUpdating, setIsUpdating] = useState(false)
  const [actualAmount, setActualAmount] = useState<number | null>(null)

  // Find question ID by matching question text
  useEffect(() => {
    const findQuestionId = async () => {
      try {
        const response = await fetch('/api/budget/accountability/questions')
        if (response.ok) {
          const data = await response.json()
          const match = data.questions?.find(
            (q: any) => q.question === question.question && q.status !== 'completed'
          )
          if (match) {
            setQuestionId(match.id)
            setIsCompleted(match.status === 'completed')
            // Load discussion history
            if (match.discussions) {
              setDiscussionMessages(match.discussions)
            }
          }
        }
      } catch (error) {
        console.error('Error finding question ID:', error)
      }
    }
    findQuestionId()
  }, [question.question])

  const handleDiscuss = async () => {
    if (!discussionInput.trim() || !questionId || isLoadingDiscussion) return

    setIsLoadingDiscussion(true)
    try {
      const response = await fetch('/api/budget/accountability/discuss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionId,
          message: discussionInput,
          conversationHistory: discussionMessages.map((m) => ({
            role: m.role,
            content: m.message,
          })),
        }),
      })

      if (response.ok) {
        const data = await response.json()
        // Add user message and AI response
        setDiscussionMessages((prev) => [
          ...prev,
          { role: 'user', message: discussionInput, created_at: new Date().toISOString() },
          { role: 'assistant', message: data.response, created_at: new Date().toISOString() },
        ])
        setDiscussionInput('')
        // Reload to get updated discussions
        const qResponse = await fetch('/api/budget/accountability/questions')
        if (qResponse.ok) {
          const qData = await qResponse.json()
          const match = qData.questions?.find((q: any) => q.id === questionId)
          if (match?.discussions) {
            setDiscussionMessages(match.discussions)
          }
        }
      } else {
        alert('Failed to send message. Please try again.')
      }
    } catch (error) {
      console.error('Error discussing question:', error)
      alert('Failed to send message. Please try again.')
    } finally {
      setIsLoadingDiscussion(false)
    }
  }

  const handleComplete = async () => {
    if (!questionId || isCompleting || isCompleted) return

    setIsCompleting(true)
    try {
      const response = await fetch('/api/budget/accountability/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questionId }),
      })

      if (response.ok) {
        setIsCompleted(true)
      } else {
        alert('Failed to complete question. Please try again.')
      }
    } catch (error) {
      console.error('Error completing question:', error)
      alert('Failed to complete question. Please try again.')
    } finally {
      setIsCompleting(false)
    }
  }

  // Get actual spending amount from transactions if available
  useEffect(() => {
    if (question.transactions && question.transactions.length > 0) {
      const total = question.transactions.reduce((sum, txn) => sum + txn.amount, 0)
      // Convert to monthly if needed (assuming transactions are for last 30 days)
      setActualAmount(total)
      setUpdateAmount(total.toFixed(2))
    }
  }, [question.transactions])

  const handleUpdateExpectedSpending = async () => {
    if (!updateAmount || isUpdating) return

    const amount = parseFloat(updateAmount)
    if (isNaN(amount) || amount < 0) {
      alert('Please enter a valid amount')
      return
    }

    setIsUpdating(true)
    try {
      const response = await fetch('/api/budget/expected-expenses/update-by-category', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: question.category,
          amount: amount,
          frequency: 'monthly', // Default to monthly
        }),
      })

      if (response.ok) {
        const data = await response.json()
        setShowUpdateModal(false)
        if (onExpectedExpenseUpdated) {
          onExpectedExpenseUpdated()
        }
        alert(
          `Expected spending for ${question.category} has been ${data.action === 'created' ? 'set' : 'updated'} to $${amount.toFixed(2)}/month`
        )
      } else {
        const error = await response.json()
        alert(error.error || 'Failed to update expected spending')
      }
    } catch (error) {
      console.error('Error updating expected spending:', error)
      alert('Failed to update expected spending. Please try again.')
    } finally {
      setIsUpdating(false)
    }
  }

  return (
    <div className="budget-analysis-card">
      <div className="flex items-start space-x-3">
        <div className="budget-analysis-badge flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center font-semibold">
          {index + 1}
        </div>
        <div className="flex-1">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <h4 className="budget-analysis-card-title mb-1">{question.question}</h4>
              <p className="text-sm budget-analysis-muted mb-1">
                <span className="font-medium budget-analysis-body">Category:</span>{' '}
                {question.category}
              </p>
              <p className="text-sm budget-analysis-body mb-2">{question.context}</p>
              {question.transactions && question.transactions.length > 0 && (
                <div className="mt-3 pt-3 border-t border-[hsl(43_76%_52%/0.25)]">
                  <p className="text-xs font-semibold budget-analysis-body mb-2">
                    Supporting Transactions ({question.transactions.length}):
                  </p>
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {question.transactions.map((txn, txnIndex) => (
                      <div
                        key={txnIndex}
                        className="budget-analysis-txn-row text-xs flex justify-between items-center px-2 py-1 rounded"
                      >
                        <span>
                          {new Date(txn.date).toLocaleDateString()} - {txn.name}
                        </span>
                        <span className="font-medium budget-analysis-negative">
                          ${txn.amount.toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {isCompleted && (
              <div className="ml-4 flex items-center budget-analysis-positive">
                <CheckCircle className="h-5 w-5" />
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="mt-3 flex gap-2 flex-wrap">
            <button
              onClick={() => setShowDiscussion(!showDiscussion)}
              className="budget-analysis-btn-soft flex items-center gap-2 px-3 py-1.5 text-sm rounded-lg transition-colors"
              disabled={isCompleted}
            >
              <MessageCircle className="h-4 w-4" />
              {showDiscussion ? 'Hide Discussion' : 'Discuss'}
              {showDiscussion ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
            <button
              onClick={() => setShowUpdateModal(true)}
              disabled={isCompleted}
              className="budget-analysis-btn-secondary flex items-center gap-2 px-3 py-1.5 text-sm rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Edit className="h-4 w-4" />
              Update Expected Spending
            </button>
            <button
              onClick={handleComplete}
              disabled={isCompleted || isCompleting || !questionId}
              className="budget-analysis-btn-success flex items-center gap-2 px-3 py-1.5 text-sm rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isCompleting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle className="h-4 w-4" />
              )}
              {isCompleted ? 'Completed' : 'Complete'}
            </button>
          </div>

          {/* Discussion Interface */}
          {showDiscussion && !isCompleted && (
            <div className="mt-4 pt-4 border-t border-[hsl(43_76%_52%/0.25)]">
              <h5 className="font-semibold text-sm mb-3 budget-analysis-section-title">
                Discussion
              </h5>

              {/* Discussion Messages */}
              <div className="space-y-3 max-h-60 overflow-y-auto mb-3">
                {discussionMessages.length === 0 ? (
                  <p className="text-sm budget-analysis-muted italic">
                    No discussion yet. Start the conversation!
                  </p>
                ) : (
                  discussionMessages.map((msg, msgIndex) => (
                    <div
                      key={msgIndex}
                      className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-lg px-3 py-2 ${
                          msg.role === 'user'
                            ? 'budget-analysis-msg-user'
                            : 'budget-analysis-msg-assistant'
                        }`}
                      >
                        <p className="text-sm">{msg.message}</p>
                      </div>
                    </div>
                  ))
                )}
                {isLoadingDiscussion && (
                  <div className="flex justify-start">
                    <div className="budget-analysis-msg-assistant rounded-lg px-3 py-2">
                      <div className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span className="text-sm budget-analysis-muted">Thinking...</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Discussion Input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={discussionInput}
                  onChange={(e) => setDiscussionInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && handleDiscuss()}
                  placeholder="Type your response..."
                  className="flex-1 px-3 py-2 border border-[hsl(43_76%_52%/0.35)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(43_76%_52%)]"
                  disabled={isLoadingDiscussion || !questionId}
                />
                <button
                  onClick={handleDiscuss}
                  disabled={!discussionInput.trim() || isLoadingDiscussion || !questionId}
                  className="budget-analysis-btn-primary px-4 py-2 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Update Expected Spending Modal */}
          {showUpdateModal && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
              <div className="budget-analysis-subcard rounded-lg p-6 max-w-md w-full mx-4">
                <h3 className="text-lg font-semibold mb-4 budget-analysis-section-title">
                  Update Expected Spending
                </h3>
                <p className="text-sm budget-analysis-muted mb-4">
                  Update the expected monthly spending for <strong>{question.category}</strong>
                </p>

                {actualAmount !== null && (
                  <div className="mb-4 p-3 budget-analysis-stat rounded-lg">
                    <p className="text-xs budget-analysis-muted mb-1">
                      Actual spending (last 30 days):
                    </p>
                    <p className="text-lg font-semibold budget-analysis-stat-value">
                      ${actualAmount.toFixed(2)}
                    </p>
                  </div>
                )}

                <div className="mb-4">
                  <label className="block text-sm font-medium budget-analysis-body mb-2">
                    Monthly Expected Amount ($)
                  </label>
                  <input
                    type="number"
                    value={updateAmount}
                    onChange={(e) => setUpdateAmount(e.target.value)}
                    step="0.01"
                    min="0"
                    className="w-full px-3 py-2 border border-[hsl(43_76%_52%/0.35)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[hsl(43_76%_52%)]"
                    placeholder="Enter monthly amount"
                  />
                </div>

                <div className="flex gap-3 justify-end">
                  <button
                    onClick={() => setShowUpdateModal(false)}
                    className="budget-analysis-outline-btn px-4 py-2 text-sm rounded-lg transition-colors"
                    disabled={isUpdating}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleUpdateExpectedSpending}
                    disabled={isUpdating || !updateAmount}
                    className="budget-analysis-btn-primary px-4 py-2 text-sm rounded-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {isUpdating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Updating...
                      </>
                    ) : (
                      'Update'
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function BudgetOptimizerModule() {
  const [connections, setConnections] = useState<BankConnection[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [cashFlowReview, setCashFlowReview] = useState<CashFlowReview | null>(null)
  const [cashFlowLedgerError, setCashFlowLedgerError] = useState(false)
  const cashFlowDestination = useRef<string | null>(null)
  const transactionLoadVersion = useRef(0)
  const [transactionsPagination, setTransactionsPagination] = useState<{
    hasMore: boolean
    total: number | null
    nextOffset: number
  }>({ hasMore: false, total: null, nextOffset: 0 })
  const [duplicateTransactionIds, setDuplicateTransactionIds] = useState<Set<string>>(new Set())
  const [duplicateScanMessage, setDuplicateScanMessage] = useState<string | null>(null)
  const [verifiedPeriods, setVerifiedPeriods] = useState<
    Array<{ id: string; start_date: string; end_date: string; updated_at?: string }>
  >([])
  const [savingVerifiedPeriod, setSavingVerifiedPeriod] = useState(false)
  const [analysis, setAnalysis] = useState<BudgetAnalysis | null>(null)
  const [analysisRunSummary, setAnalysisRunSummary] = useState<BudgetAnalysisRunSummary | null>(
    null
  )
  const [analysisSpendingSummary, setAnalysisSpendingSummary] = useState<Record<
    string,
    unknown
  > | null>(null)
  const [savedPeriodNetWorth, setSavedPeriodNetWorth] = useState<NetWorthPeriodChange | null>(null)
  const [savedAnalyses, setSavedAnalyses] = useState<SavedBudgetAnalysis[]>([])
  const [showSaveAnalysisModal, setShowSaveAnalysisModal] = useState(false)
  const [showLoadAnalysisModal, setShowLoadAnalysisModal] = useState(false)
  const [saveAnalysisName, setSaveAnalysisName] = useState('')
  const [savingAnalysis, setSavingAnalysis] = useState(false)
  const [manualAccounts, setManualAccounts] = useState<ManualAccount[]>([])
  const [expectedIncome, setExpectedIncome] = useState<ExpectedIncome[]>([])
  const [expectedExpenses, setExpectedExpenses] = useState<ExpectedExpense[]>([])
  const [potentialIncome, setPotentialIncome] = useState<PotentialItem[]>([])
  const [potentialExpenses, setPotentialExpenses] = useState<PotentialItem[]>([])
  const [allDashboardGoals, setAllDashboardGoals] = useState<
    Array<{
      id: string
      title: string
      description?: string
      goal_type: string
      target_value?: number
      target_unit?: string
      status: string
      priority_level?: number
    }>
  >([])
  const [incomeGoals, setIncomeGoals] = useState<
    Array<{
      id: string
      title: string
      description?: string
      goal_type: string
      target_value?: number
      target_unit?: string
      status: string
    }>
  >([])
  const [budgetReductionGoals, setBudgetReductionGoals] = useState<
    Array<{
      id: string
      title: string
      description?: string
      goal_type: string
      target_value?: number
      target_unit?: string
      status: string
    }>
  >([])
  const [goalSuggestions, setGoalSuggestions] = useState<{
    incomeSuggestions: Array<{ title: string; description: string; suggestedTarget?: number }>
    budgetReductionSuggestions: Array<{
      title: string
      description: string
      suggestedTarget?: number
    }>
  }>({ incomeSuggestions: [], budgetReductionSuggestions: [] })
  const [showIncomeGoalModal, setShowIncomeGoalModal] = useState(false)
  const [showBudgetReductionGoalModal, setShowBudgetReductionGoalModal] = useState(false)
  const [showTransactionRulesModal, setShowTransactionRulesModal] = useState(false)
  const [selectedTransactionId, setSelectedTransactionId] = useState<string | null>(null)
  const [amountEditInput, setAmountEditInput] = useState('')

  useEffect(() => {
    if (!selectedTransactionId) {
      setAmountEditInput('')
      return
    }
    const selected = transactions.find((t) => t.id === selectedTransactionId)
    if (selected) {
      const source = selected.source_amount ?? selected.amount
      setAmountEditInput(
        String(
          selected.ledger_amount ??
            selected.amount ??
            ledgerDisplayAmount(source, selected.amount_override)
        )
      )
    }
  }, [selectedTransactionId, transactions])

  const [flaggedTransactions, setFlaggedTransactions] = useState<Transaction[]>([])
  const [showFlaggedSection, setShowFlaggedSection] = useState(false)
  const [transactionRules, setTransactionRules] = useState<TransactionRule[]>([])
  const [transactionRuleForm, setTransactionRuleForm] = useState<{
    keyword: string
    transaction_type: 'income' | 'expense' | 'transfer'
    category_type: 'personal' | 'business'
  }>({
    keyword: '',
    transaction_type: 'expense',
    category_type: 'personal',
  })
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null)
  const [isLoadingRules, setIsLoadingRules] = useState(false)
  const [isSavingRule, setIsSavingRule] = useState(false)

  const transactionPeriodSummary = useMemo(
    () => summarizeLedgerTransactions(transactions, transactionRules),
    [transactions, transactionRules]
  )
  const displayedTransactions = useMemo(() => {
    if (!cashFlowReview?.filter) return transactions
    const ids = new Set(cashFlowReview.filter.ids)
    return transactions.filter((tx) => ids.has(tx.id))
  }, [cashFlowReview, transactions])

  const [netWorthPoints, setNetWorthPoints] = useState<{ date: string; netWorth: number }[]>([])
  const [netWorthFirstConnection, setNetWorthFirstConnection] = useState<string | null>(null)
  const [netWorthLoading, setNetWorthLoading] = useState(false)
  const [incomeGoalForm, setIncomeGoalForm] = useState({
    title: '',
    description: '',
    goal_type: 'monthly' as 'weekly' | 'monthly' | 'quarterly' | 'yearly',
    target_value: '',
    target_unit: 'dollars',
    priority_level: 3,
    target_date: '',
  })
  const [budgetReductionGoalForm, setBudgetReductionGoalForm] = useState({
    title: '',
    description: '',
    goal_type: 'monthly' as 'weekly' | 'monthly' | 'quarterly' | 'yearly',
    target_value: '',
    target_unit: 'dollars',
    priority_level: 3,
    target_date: '',
  })
  const [isLoading, setIsLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<
    'overview' | 'transactions' | 'income-expenses' | 'analysis' | 'tax-advisor' | 'settings'
  >('overview')
  const [dateRange, setDateRange] = useState({
    start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    end: new Date().toISOString().split('T')[0],
  })
  const openCashFlowTransactions = (review: CashFlowReview) => {
    cashFlowDestination.current = 'budget-transactions-heading'
    transactionLoadVersion.current++
    setCashFlowReview(review)
    setCashFlowLedgerError(false)
    setSelectedTransactionId(review.filter?.ids.length === 1 ? review.filter.ids[0] : null)
    setTransactions([])
    setIsLoading(true)
    setDateRange(review.range)
    setActiveTab('transactions')
  }
  const openCashFlowPlanning = (kind: 'income' | 'expense') => {
    cashFlowDestination.current = `budget-expected-${kind}-heading`
    setActiveTab('income-expenses')
  }

  useEffect(() => {
    const id = cashFlowDestination.current
    if (!id) return
    const heading = document.getElementById(id)
    if (heading) {
      cashFlowDestination.current = null
      heading.focus()
    }
  }, [activeTab])
  const [analysisDateRange, setAnalysisDateRange] = useState({
    start: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    end: new Date().toISOString().split('T')[0],
  })
  const periodNetWorth = useMemo(() => {
    const live = netWorthChangeForPeriod(
      netWorthPoints,
      analysisDateRange.start,
      analysisDateRange.end
    )
    if (live.change != null) return live
    return savedPeriodNetWorth
  }, [netWorthPoints, analysisDateRange.start, analysisDateRange.end, savedPeriodNetWorth])
  const [showManualAccountModal, setShowManualAccountModal] = useState(false)
  const [editingAccount, setEditingAccount] = useState<ManualAccount | null>(null)
  const [manualAccountForm, setManualAccountForm] = useState({
    institution_name: '',
    account_name: '',
    account_type: 'investment' as 'investment' | 'loan' | 'asset' | 'other',
    amount: '',
    notes: '',
  })
  const [showIncomeModal, setShowIncomeModal] = useState(false)
  const [editingIncome, setEditingIncome] = useState<ExpectedIncome | null>(null)
  const [incomeForm, setIncomeForm] = useState({
    category: '',
    amount: '',
    frequency: 'monthly' as
      | 'weekly'
      | 'biweekly'
      | 'monthly'
      | 'quarterly'
      | 'annually'
      | 'one-time',
    notes: '',
  })
  const [showExpenseModal, setShowExpenseModal] = useState(false)
  const [editingExpense, setEditingExpense] = useState<ExpectedExpense | null>(null)
  const [showPotentialIncomeModal, setShowPotentialIncomeModal] = useState(false)
  const [showPotentialExpenseModal, setShowPotentialExpenseModal] = useState(false)
  const [editingPotentialIncome, setEditingPotentialIncome] = useState<PotentialItem | null>(null)
  const [editingPotentialExpense, setEditingPotentialExpense] = useState<PotentialItem | null>(null)
  const [potentialIncomeForm, setPotentialIncomeForm] = useState({
    category: '',
    amount: '',
    months_out: 1 as 1 | 2 | 3,
    notes: '',
  })
  const [potentialExpenseForm, setPotentialExpenseForm] = useState({
    category: '',
    amount: '',
    months_out: 1 as 1 | 2 | 3,
    notes: '',
  })
  const [potentialActionId, setPotentialActionId] = useState<string | null>(null)

  const totalMonthlyIncome = useMemo(() => sumActiveMonthlyIncome(expectedIncome), [expectedIncome])
  const totalMonthlyExpenses = useMemo(
    () => sumActiveMonthlyExpenses(expectedExpenses),
    [expectedExpenses]
  )
  const totalPotentialIncome = useMemo(() => sumActivePotential(potentialIncome), [potentialIncome])
  const totalPotentialExpenses = useMemo(
    () => sumActivePotential(potentialExpenses),
    [potentialExpenses]
  )
  const budgetNetMonthly = totalMonthlyIncome - totalMonthlyExpenses
  const [expenseForm, setExpenseForm] = useState({
    category: '',
    amount: '',
    frequency: 'monthly' as
      | 'weekly'
      | 'biweekly'
      | 'monthly'
      | 'quarterly'
      | 'annually'
      | 'one-time',
    notes: '',
  })

  // TurboTax business expense categories
  const expenseCategories = [
    'Rent',
    'Utilities',
    'Groceries',
    'Car Payment',
    'Car Insurance',
    'Gasoline',
    'Meals & Entertainment',
    'Meetings',
    'Subscriptions',
    'Travel',
    'Office Supplies',
    'Professional Services',
    'Marketing & Advertising',
    'Software & Subscriptions',
    'Internet & Phone',
    'Insurance',
    'Legal & Professional Fees',
    'Bank Fees',
    'Depreciation',
    'Home Office',
    'Business Equipment',
    'Repairs & Maintenance',
    'Other',
  ]

  const incomeCategories = [
    'Job',
    'Client Account',
    'Freelance',
    'Real Estate',
    'Dividends',
    'Interest',
    'Rental Income',
    'Investment Income',
    'Side Business',
    'Other',
  ]

  // Load bank connections, manual accounts, income, expenses, goals, and transaction rules on component mount
  useEffect(() => {
    loadBankConnections()
    loadManualAccounts()
    loadExpectedIncome()
    loadExpectedExpenses()
    loadPotentialIncome()
    loadPotentialExpenses()
    loadGoals()
    loadTransactionRules()
    void loadSavedAnalyses()
  }, [])

  const loadNetWorthHistory = useCallback(async () => {
    if (connections.length === 0 && manualAccounts.length === 0) return
    setNetWorthLoading(true)
    try {
      const res = await fetch('/api/budget/net-worth-history', {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (!res.ok) return
      const data = await res.json()
      setNetWorthPoints(data.points || [])
      setNetWorthFirstConnection(data.first_connection_date ?? null)
    } catch (e) {
      console.error('Failed to load net worth history:', e)
    } finally {
      setNetWorthLoading(false)
    }
  }, [connections.length, manualAccounts.length])

  useEffect(() => {
    if (activeTab !== 'overview' && activeTab !== 'analysis') return
    void loadNetWorthHistory()
  }, [activeTab, loadNetWorthHistory])

  // Load transaction rules and flagged transactions when transactions tab is opened
  useEffect(() => {
    if (activeTab === 'transactions') {
      loadTransactionRules()
      loadFlaggedTransactions()
      void loadVerifiedPeriods()
    }
  }, [activeTab])

  // Regenerate suggestions when expected expenses or dashboard goals change
  useEffect(() => {
    if (allDashboardGoals.length > 0 || expectedExpenses.length > 0) {
      generateGoalSuggestions(allDashboardGoals)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expectedExpenses])

  // Auto-sync and load transactions when transactions tab is opened or date range changes
  useEffect(() => {
    if (activeTab === 'transactions' && dateRange.start && dateRange.end) {
      let cancelled = false
      const controller = new AbortController()
      // First sync from Plaid, then load from database
      const syncAndLoad = async () => {
        // A cash-flow drilldown reviews the stored ledger. Sync remains available explicitly.
        if (cashFlowReview) {
          await loadTransactionsForCashFlow(controller.signal)
          return
        }
        // Fetch connections fresh to ensure we have the latest
        const currentConnections = await fetch('/api/budget/connections')
          .then((res) => res.json())
          .then((data) => data.connections || [])
          .catch(() => [])

        if (!cancelled && currentConnections.length > 0) {
          // Sync transactions from Plaid for the selected date range (silently, without alerts)
          try {
            for (const connection of currentConnections) {
              if (cancelled) return
              if (connection.status === 'active') {
                try {
                  await fetch('/api/modules/budget-optimizer/plaid/sync-transactions', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      bank_connection_id: connection.id,
                      start_date: dateRange.start,
                      end_date: dateRange.end,
                    }),
                  })
                  // Silently handle errors during auto-sync (don't show alerts)
                } catch (error) {
                  console.error(`Error auto-syncing ${connection.institution_name}:`, error)
                }
              }
            }
          } catch (error) {
            console.error('Error during auto-sync:', error)
          }
        }
        // Load transactions from database after sync
        if (!cancelled) await loadTransactions()
      }
      void syncAndLoad()
      return () => {
        cancelled = true
        controller.abort()
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, dateRange.start, dateRange.end])

  useEffect(() => {
    setDuplicateTransactionIds(new Set())
    setDuplicateScanMessage(null)
  }, [dateRange.start, dateRange.end])

  const loadGoals = async () => {
    try {
      // Load budget goals (manually entered from Budget Advisor)
      const budgetGoalsResponse = await fetch('/api/budget/goals')
      if (budgetGoalsResponse.ok) {
        const budgetGoalsData = await budgetGoalsResponse.json()
        const budgetGoals = budgetGoalsData.goals || []

        // Separate income and budget reduction goals
        const income = budgetGoals.filter((g: any) => g.goal_category === 'income')
        const budgetReduction = budgetGoals.filter(
          (g: any) => g.goal_category === 'budget_reduction'
        )

        setIncomeGoals(income)
        setBudgetReductionGoals(budgetReduction)
      }

      // Load dashboard goals for suggestions
      const dashboardGoalsResponse = await fetch('/api/goals')
      if (dashboardGoalsResponse.ok) {
        const dashboardGoalsData = await dashboardGoalsResponse.json()
        const allGoals = (dashboardGoalsData.goals || []).filter(
          (goal: any) => goal.status === 'active'
        )

        // Store all dashboard goals for suggestions
        setAllDashboardGoals(allGoals)

        // Generate suggestions based on dashboard goals
        generateGoalSuggestions(allGoals)
      }
    } catch (error) {
      console.error('Error loading goals:', error)
    }
  }

  const generateGoalSuggestions = (dashboardGoals: any[]) => {
    const incomeSuggestions: Array<{
      title: string
      description: string
      suggestedTarget?: number
    }> = []
    const budgetReductionSuggestions: Array<{
      title: string
      description: string
      suggestedTarget?: number
    }> = []

    // Analyze dashboard goals for income-related suggestions
    dashboardGoals.forEach((goal: any) => {
      const title = goal.title?.toLowerCase() || ''
      const desc = goal.description?.toLowerCase() || ''

      // Check if this goal suggests an income opportunity
      if (
        title.includes('business') ||
        title.includes('side') ||
        title.includes('freelance') ||
        title.includes('consulting') ||
        title.includes('startup') ||
        desc.includes('business') ||
        desc.includes('income') ||
        desc.includes('revenue')
      ) {
        // Generate income suggestion based on the goal
        if (title.includes('side') || desc.includes('side')) {
          incomeSuggestions.push({
            title: 'Launch Side Business',
            description: `Based on your goal "${goal.title}", consider setting an income target for your side business.`,
            suggestedTarget:
              goal.target_value && typeof goal.target_value === 'number'
                ? goal.target_value
                : undefined,
          })
        } else if (title.includes('new') || title.includes('start') || title.includes('launch')) {
          incomeSuggestions.push({
            title: 'New Business Income Target',
            description: `Based on your goal "${goal.title}", consider setting a monthly income target for your new business.`,
            suggestedTarget:
              goal.target_value && typeof goal.target_value === 'number'
                ? goal.target_value / 12
                : undefined,
          })
        } else {
          incomeSuggestions.push({
            title: 'Increase Income from Business',
            description: `Based on your goal "${goal.title}", consider setting a specific income target.`,
            suggestedTarget:
              goal.target_value && typeof goal.target_value === 'number'
                ? goal.target_value
                : undefined,
          })
        }
      }
    })

    // Analyze dashboard goals and transactions for budget reduction suggestions
    // Check for spending patterns or goals that suggest cost reduction
    const hasSubscriptionSpending = expectedExpenses.some((exp) =>
      exp.category.toLowerCase().includes('subscription')
    )
    const subscriptionTotal = expectedExpenses
      .filter((exp) => exp.category.toLowerCase().includes('subscription'))
      .reduce((sum, exp) => sum + budgetMonthlyEquivalent(exp.amount, exp.frequency), 0)

    if (hasSubscriptionSpending && subscriptionTotal > 100) {
      budgetReductionSuggestions.push({
        title: 'Reduce Subscription Costs',
        description: `You're currently spending ${formatCurrency(subscriptionTotal)}/month on subscriptions. Consider reducing by 20-30%.`,
        suggestedTarget: subscriptionTotal * 0.25,
      })
    }

    const hasMealsSpending = expectedExpenses.some(
      (exp) =>
        exp.category.toLowerCase().includes('meal') ||
        exp.category.toLowerCase().includes('entertainment') ||
        exp.category.toLowerCase().includes('dining')
    )
    const mealsTotal = expectedExpenses
      .filter(
        (exp) =>
          exp.category.toLowerCase().includes('meal') ||
          exp.category.toLowerCase().includes('entertainment') ||
          exp.category.toLowerCase().includes('dining')
      )
      .reduce((sum, exp) => sum + budgetMonthlyEquivalent(exp.amount, exp.frequency), 0)

    if (hasMealsSpending && mealsTotal > 200) {
      budgetReductionSuggestions.push({
        title: 'Reduce Meals & Entertainment Spending',
        description: `You're currently spending ${formatCurrency(mealsTotal)}/month on meals and entertainment. Consider meal planning to save 20-30%.`,
        suggestedTarget: mealsTotal * 0.25,
      })
    }

    // Check dashboard goals for budget reduction hints
    dashboardGoals.forEach((goal: any) => {
      const title = goal.title?.toLowerCase() || ''
      const desc = goal.description?.toLowerCase() || ''

      if (
        title.includes('reduce') ||
        title.includes('save') ||
        title.includes('cut') ||
        title.includes('spending') ||
        title.includes('budget') ||
        desc.includes('reduce') ||
        desc.includes('save money') ||
        desc.includes('cut costs')
      ) {
        if (title.includes('subscription')) {
          budgetReductionSuggestions.push({
            title: 'Reduce Subscription Expenses',
            description: `Based on your goal "${goal.title}", set a specific target for subscription reduction.`,
          })
        } else if (
          title.includes('meal') ||
          title.includes('dining') ||
          title.includes('entertainment')
        ) {
          budgetReductionSuggestions.push({
            title: 'Cut Meal & Entertainment Costs',
            description: `Based on your goal "${goal.title}", set a specific monthly reduction target.`,
          })
        } else {
          budgetReductionSuggestions.push({
            title: 'Overall Spending Reduction',
            description: `Based on your goal "${goal.title}", consider setting a specific monthly reduction target.`,
          })
        }
      }
    })

    setGoalSuggestions({
      incomeSuggestions: incomeSuggestions.slice(0, 3), // Limit to 3 suggestions
      budgetReductionSuggestions: budgetReductionSuggestions.slice(0, 3),
    })
  }

  const handleAddIncomeGoal = () => {
    setIncomeGoalForm({
      title: '',
      description: '',
      goal_type: 'monthly',
      target_value: '',
      target_unit: 'dollars',
      priority_level: 3,
      target_date: '',
    })
    setShowIncomeGoalModal(true)
  }

  const handleSaveIncomeGoal = async () => {
    if (!incomeGoalForm.title || !incomeGoalForm.target_value) {
      alert('Please fill in title and target value')
      return
    }

    setIsLoading(true)
    try {
      const response = await fetch('/api/budget/goals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...incomeGoalForm,
          goal_category: 'income',
          target_value: parseFloat(incomeGoalForm.target_value),
          description: incomeGoalForm.description || undefined,
          target_date: incomeGoalForm.target_date || undefined,
        }),
      })

      if (response.ok) {
        const newGoal = await response.json()
        // Add the new goal to income goals list (manually entered)
        setIncomeGoals([...incomeGoals, newGoal.goal])
        setShowIncomeGoalModal(false)
        setIncomeGoalForm({
          title: '',
          description: '',
          goal_type: 'monthly',
          target_value: '',
          target_unit: 'dollars',
          priority_level: 3,
          target_date: '',
        })
        alert('✅ Income goal created! It will appear as a recommendation on your dashboard.')
      } else {
        const error = await response.json()
        alert(
          [error.error || 'Failed to create income goal', error.details]
            .filter(Boolean)
            .join('\n\n')
        )
      }
    } catch (error) {
      console.error('Error creating income goal:', error)
      alert('Failed to create income goal')
    } finally {
      setIsLoading(false)
    }
  }

  const handleAddBudgetReductionGoal = () => {
    setBudgetReductionGoalForm({
      title: '',
      description: '',
      goal_type: 'monthly',
      target_value: '',
      target_unit: 'dollars',
      priority_level: 3,
      target_date: '',
    })
    setShowBudgetReductionGoalModal(true)
  }

  const handleSaveBudgetReductionGoal = async () => {
    if (!budgetReductionGoalForm.title || !budgetReductionGoalForm.target_value) {
      alert('Please fill in title and target value')
      return
    }

    setIsLoading(true)
    try {
      const response = await fetch('/api/budget/goals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...budgetReductionGoalForm,
          goal_category: 'budget_reduction',
          target_value: parseFloat(budgetReductionGoalForm.target_value),
          description: budgetReductionGoalForm.description || undefined,
          target_date: budgetReductionGoalForm.target_date || undefined,
        }),
      })

      if (response.ok) {
        const newGoal = await response.json()
        // Add the new goal to budget reduction goals list (manually entered)
        setBudgetReductionGoals([...budgetReductionGoals, newGoal.goal])
        setShowBudgetReductionGoalModal(false)
        setBudgetReductionGoalForm({
          title: '',
          description: '',
          goal_type: 'monthly',
          target_value: '',
          target_unit: 'dollars',
          priority_level: 3,
          target_date: '',
        })
        alert(
          '✅ Budget reduction goal created! It will appear as a recommendation on your dashboard.'
        )
      } else {
        const error = await response.json()
        alert(
          [error.error || 'Failed to create budget reduction goal', error.details]
            .filter(Boolean)
            .join('\n\n')
        )
      }
    } catch (error) {
      console.error('Error creating budget reduction goal:', error)
      alert('Failed to create budget reduction goal')
    } finally {
      setIsLoading(false)
    }
  }

  const loadBankConnections = async () => {
    try {
      const response = await fetch('/api/budget/connections')
      if (response.ok) {
        const data = await response.json()
        setConnections(data.connections || [])
      }
    } catch (error) {
      console.error('Error loading bank connections:', error)
    }
  }

  const loadTransactionRules = async () => {
    setIsLoadingRules(true)
    try {
      const response = await fetch('/api/budget/transaction-rules', { credentials: 'same-origin' })
      if (response.ok) {
        const data = await response.json()
        setTransactionRules(data.rules || [])
      } else {
        console.error('Failed to load transaction rules')
      }
    } catch (error) {
      console.error('Error loading transaction rules:', error)
    } finally {
      setIsLoadingRules(false)
    }
  }

  const loadVerifiedPeriods = async () => {
    try {
      const response = await fetch('/api/budget/verified-periods')
      if (response.ok) {
        const data = await response.json()
        setVerifiedPeriods(data.periods || [])
      }
    } catch (error) {
      console.error('Error loading verified periods:', error)
    }
  }

  const saveVerifiedPeriodForDateRange = async () => {
    if (!dateRange.start || !dateRange.end) {
      alert('Choose a start and end date first.')
      return
    }
    if (connections.length === 0) {
      alert('Connect a bank account before saving a verified period.')
      return
    }
    setSavingVerifiedPeriod(true)
    try {
      const response = await fetch('/api/budget/verified-periods', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          start_date: dateRange.start,
          end_date: dateRange.end,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (response.ok) {
        await loadVerifiedPeriods()
        alert(
          `Saved verified data for ${dateRange.start} → ${dateRange.end} (${data.transaction_count ?? 0} transactions). Budget analysis will reuse this summary when the data has not changed, which reduces AI context size.`
        )
      } else {
        alert(
          data.hint
            ? `${data.error || 'Save failed'}\n\n${data.hint}`
            : data.error || data.details || 'Failed to save verified period.'
        )
      }
    } catch (error) {
      console.error('Error saving verified period:', error)
      alert('Failed to save verified period.')
    } finally {
      setSavingVerifiedPeriod(false)
    }
  }

  const saveTransactionRule = async () => {
    if (!transactionRuleForm.keyword.trim()) {
      alert('Please enter a keyword')
      return
    }

    setIsSavingRule(true)
    try {
      const url = editingRuleId
        ? `/api/budget/transaction-rules/${editingRuleId}`
        : '/api/budget/transaction-rules'
      const method = editingRuleId ? 'PUT' : 'POST'

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(transactionRuleForm),
      })

      if (response.ok) {
        await loadTransactionRules()
        setTransactionRuleForm({
          keyword: '',
          transaction_type: 'expense',
          category_type: 'personal',
        })
        setEditingRuleId(null)
      } else {
        const error = await response.json()
        const errorMessage = error.details
          ? `${error.error}\n\n${error.details}`
          : error.error || 'Failed to save rule'
        alert(errorMessage)
      }
    } catch (error) {
      console.error('Error saving transaction rule:', error)
      alert('Failed to save rule. Please try again.')
    } finally {
      setIsSavingRule(false)
    }
  }

  const deleteTransactionRule = async (ruleId: string) => {
    if (!confirm('Are you sure you want to delete this rule?')) {
      return
    }

    try {
      const response = await fetch(`/api/budget/transaction-rules/${ruleId}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })

      if (response.ok) {
        await loadTransactionRules()
      } else {
        const error = await response.json()
        alert(error.error || 'Failed to delete rule')
      }
    } catch (error) {
      console.error('Error deleting transaction rule:', error)
      alert('Failed to delete rule. Please try again.')
    }
  }

  const editTransactionRule = (rule: TransactionRule) => {
    setTransactionRuleForm({
      keyword: rule.keyword,
      transaction_type: rule.transaction_type,
      category_type: rule.category_type,
    })
    setEditingRuleId(rule.id)
  }

  const loadTransactionsForCashFlow = async (signal?: AbortSignal) => {
    const loadVersion = ++transactionLoadVersion.current
    setIsLoading(true)
    setCashFlowLedgerError(false)
    setTransactionsPagination({ hasMore: false, total: null, nextOffset: 0 })
    try {
      const rows = await loadCashFlowLedger<Transaction>(dateRange, signal)
      if (transactionLoadVersion.current === loadVersion && !signal?.aborted) {
        setTransactions(collapseLedgerDuplicates(rows))
      }
    } catch (error) {
      if (transactionLoadVersion.current === loadVersion && !signal?.aborted) {
        console.error('Error loading cash-flow transactions:', error)
        setCashFlowLedgerError(true)
        setTransactions([])
      }
    } finally {
      if (transactionLoadVersion.current === loadVersion) setIsLoading(false)
    }
  }

  const loadTransactions = async () => {
    if (!dateRange.start || !dateRange.end) {
      console.warn('Date range not set, skipping transaction load')
      return
    }
    if (cashFlowReview) return loadTransactionsForCashFlow()

    const loadVersion = ++transactionLoadVersion.current
    setIsLoading(true)
    setTransactionsPagination({ hasMore: false, total: null, nextOffset: 0 })
    try {
      const allTransactions: Transaction[] = []
      const pageSize = 1000
      let offset = 0
      let hasMore = true
      let lastTotal: number | null = null

      while (hasMore) {
        const response = await fetch(
          `/api/budget/transactions?start_date=${dateRange.start}&end_date=${dateRange.end}&limit=${pageSize}&offset=${offset}`,
          { credentials: 'same-origin' }
        )
        if (!response.ok) break

        const data = await response.json()
        const page = data.transactions || []
        const pagination = data.pagination || {}

        allTransactions.push(...page)
        lastTotal = pagination.total ?? lastTotal

        // Use server next_offset (DB row advance), not len(page)—exclusions shrink visible rows per page.
        hasMore = pagination.has_more === true
        if (!hasMore) break
        const next =
          typeof pagination.next_offset === 'number' ? pagination.next_offset : offset + pageSize
        if (next <= offset) break
        offset = next
      }

      const seen = new Set<string>()
      const uniqueTransactions = allTransactions.filter((t: Transaction) => {
        if (seen.has(t.id)) return false
        seen.add(t.id)
        return true
      })
      const visibleTransactions = collapseLedgerDuplicates(uniqueTransactions)

      if (transactionLoadVersion.current !== loadVersion) return
      setTransactions(visibleTransactions)
      setTransactionsPagination({
        hasMore: false,
        total: lastTotal ?? visibleTransactions.length,
        nextOffset: 0,
      })
    } catch (error) {
      console.error('Error loading transactions:', error)
      if (transactionLoadVersion.current === loadVersion) setTransactions([])
    } finally {
      if (transactionLoadVersion.current === loadVersion) setIsLoading(false)
    }
  }

  const scanForDuplicateTransactions = () => {
    const { duplicateIds, groupCount } = findDuplicateTransactions(transactions)

    setDuplicateTransactionIds(duplicateIds)

    if (duplicateIds.size === 0) {
      setDuplicateScanMessage(
        'No duplicate transactions found in this date range (same bank transaction number or matching amount across accounts within a few days).'
      )
      return
    }

    setDuplicateScanMessage(
      `Found ${duplicateIds.size} transaction${duplicateIds.size !== 1 ? 's' : ''} in ${groupCount} duplicate group${groupCount !== 1 ? 's' : ''} (same transaction number or mirrored payment across accounts).`
    )
  }

  const clearDuplicateScan = () => {
    setDuplicateTransactionIds(new Set())
    setDuplicateScanMessage(null)
  }

  const loadMoreTransactions = async () => {
    if (!dateRange.start || !dateRange.end || transactionsPagination.hasMore === false) return

    setIsLoading(true)
    try {
      const limit = 1000
      const offset = transactionsPagination.nextOffset

      const response = await fetch(
        `/api/budget/transactions?start_date=${dateRange.start}&end_date=${dateRange.end}&limit=${limit}&offset=${offset}`,
        { credentials: 'same-origin' }
      )
      if (!response.ok) return

      const data = await response.json()
      const page = data.transactions || []
      const pagination = data.pagination || {}

      if (page.length > 0) {
        const seen = new Set(transactions.map((t) => t.id))
        const newOnes = page.filter((t: Transaction) => !seen.has(t.id))
        setTransactions((prev) => collapseLedgerDuplicates([...prev, ...newOnes]))
      }

      setTransactionsPagination((prev) => ({
        hasMore: pagination.has_more === true,
        total: pagination.total ?? prev.total,
        nextOffset:
          typeof pagination.next_offset === 'number' ? pagination.next_offset : offset + limit,
      }))
    } catch (error) {
      console.error('Error loading more transactions:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const excludeTransaction = async (transactionId: string) => {
    if (
      !confirm('Remove this duplicate transaction from the list? It will be hidden from your view.')
    ) {
      return
    }
    try {
      const response = await fetch(`/api/budget/transactions/${transactionId}/exclude`, {
        method: 'POST',
        credentials: 'same-origin',
      })
      if (response.ok) {
        setTransactions((prev) => prev.filter((t) => t.id !== transactionId))
        setSelectedTransactionId(null)
      } else {
        const err = await response.json()
        const msg =
          [err.error, err.details, err.hint].filter(Boolean).join('\n\n') ||
          'Failed to remove transaction'
        alert(msg)
      }
    } catch (error) {
      console.error('Error excluding transaction:', error)
      alert('Failed to remove transaction')
    }
  }

  const loadFlaggedTransactions = async () => {
    try {
      const res = await fetch('/api/budget/flagged-transactions')
      if (res.ok) {
        const data = await res.json()
        const list = data.transactions || []
        setFlaggedTransactions(list)
        if (list.length > 0) setShowFlaggedSection(true)
      }
    } catch (error) {
      console.error('Error loading flagged transactions:', error)
    }
  }

  const flagTransaction = async (transactionId: string) => {
    try {
      const response = await fetch(`/api/budget/transactions/${transactionId}/flag`, {
        method: 'POST',
        credentials: 'same-origin',
      })
      if (response.ok) {
        setTransactions((prev) =>
          prev.map((t) => (t.id === transactionId ? { ...t, is_flagged: true } : t))
        )
        await loadFlaggedTransactions()
      } else {
        const err = await response.json()
        alert(err.hint ? `${err.error}\n\n${err.hint}` : err.error || 'Failed to flag transaction')
      }
    } catch (error) {
      console.error('Error flagging transaction:', error)
      alert('Failed to flag transaction')
    }
  }

  const resolveFlaggedTransaction = async (transactionId: string) => {
    try {
      const response = await fetch(`/api/budget/transactions/${transactionId}/flag`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resolved: true }),
      })
      if (response.ok) {
        setFlaggedTransactions((prev) => prev.filter((t) => t.id !== transactionId))
        setTransactions((prev) =>
          prev.map((t) => (t.id === transactionId ? { ...t, is_flagged: false } : t))
        )
      } else {
        const err = await response.json()
        alert(err.error || 'Failed to mark as managed')
      }
    } catch (error) {
      console.error('Error resolving flag:', error)
      alert('Failed to mark as managed')
    }
  }

  const setTransactionTypeOverride = async (
    transactionId: string,
    typeOverride: 'income' | 'expense' | 'transfer'
  ) => {
    try {
      const response = await fetch(`/api/budget/transactions/${transactionId}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type_override: typeOverride }),
      })
      if (response.ok) {
        const data = await response.json()
        setTransactions((prev) =>
          prev.map((t) => {
            if (t.id !== transactionId) return t
            const sourceAmount = t.source_amount ?? t.amount
            const nextOverride =
              data.amount_override !== undefined ? data.amount_override : t.amount_override
            const ledgerAmount = ledgerDisplayAmount(sourceAmount, nextOverride)
            return {
              ...t,
              type_override: typeOverride,
              amount_override: nextOverride,
              amount: ledgerAmount,
              ledger_amount: ledgerAmount,
            }
          })
        )
        setSelectedTransactionId(null)
      } else {
        const err = await response.json()
        const msg = err.hint
          ? `${err.error || 'Failed to update transaction type'}\n\n${err.hint}`
          : err.error || 'Failed to update transaction type'
        alert(msg)
      }
    } catch (error) {
      console.error('Error setting transaction type override:', error)
      alert('Failed to update transaction type')
    }
  }

  const setTransactionAmountOverride = async (
    transactionId: string,
    amountOverride: number | null
  ) => {
    try {
      const response = await fetch(`/api/budget/transactions/${transactionId}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount_override: amountOverride }),
      })
      if (response.ok) {
        const data = await response.json()
        setTransactions((prev) =>
          prev.map((t) => {
            if (t.id !== transactionId) return t
            const sourceAmount = t.source_amount ?? t.amount
            const nextOverride =
              data.amount_override !== undefined ? data.amount_override : amountOverride
            const ledgerAmount = ledgerDisplayAmount(sourceAmount, nextOverride)
            return {
              ...t,
              source_amount: sourceAmount,
              amount_override: nextOverride,
              amount: ledgerAmount,
              ledger_amount: ledgerAmount,
              type_override:
                data.type_override !== undefined ? data.type_override : t.type_override,
            }
          })
        )
        setSelectedTransactionId(null)
      } else {
        const err = await response.json()
        const msg = err.hint
          ? `${err.error || 'Failed to update transaction amount'}\n\n${err.hint}`
          : err.error || 'Failed to update transaction amount'
        alert(msg)
      }
    } catch (error) {
      console.error('Error setting transaction amount override:', error)
      alert('Failed to update transaction amount')
    }
  }

  const saveSelectedTransactionAmount = (transactionId: string) => {
    const parsed = parseFloat(amountEditInput)
    if (!Number.isFinite(parsed) || parsed <= 0) {
      alert('Enter a positive dollar amount. Use the up/down arrows to mark income vs expense.')
      return
    }
    void setTransactionAmountOverride(transactionId, parsed)
  }

  const resetSelectedTransactionAmount = (transaction: Transaction) => {
    void setTransactionAmountOverride(transaction.id, null)
  }

  const handleBankConnectionSuccess = async (connectionId: string, institutionName: string) => {
    console.log('Bank connection successful:', institutionName)
    alert(`✅ Successfully connected ${institutionName}!`)

    // Reload connections and transactions
    await loadBankConnections()

    // Auto-sync transactions for the new connection
    await syncTransactions(connectionId)
  }

  const handleBankConnectionError = (error: string) => {
    console.error('Bank connection error:', error)
    alert(`Failed to connect bank: ${error}`)
  }

  const syncTransactions = async (connectionId: string) => {
    setIsLoading(true)
    try {
      const response = await fetch('/api/modules/budget-optimizer/plaid/sync-transactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          bank_connection_id: connectionId,
          start_date: dateRange.start,
          end_date: dateRange.end,
        }),
      })

      const data = await response.json()

      if (response.ok) {
        console.log('Sync result:', data)
        // Reload transactions after sync
        await loadTransactions()
        // Reload connections to update last sync time
        await loadBankConnections()
        await loadNetWorthHistory()
        alert(`✅ Synced ${data.transactions_synced || 0} new transactions`)
      } else {
        // Handle specific error cases
        if (data.requires_reconnect) {
          alert(
            `⚠️ ${data.message || 'Your bank connection needs attention. Please reconnect your bank account.'}`
          )
          await loadBankConnections() // Reload to show updated status
        } else {
          alert(`❌ ${data.message || data.error || 'Failed to sync transactions'}`)
        }
      }
    } catch (error) {
      console.error('Error syncing transactions:', error)
      alert('❌ Failed to sync transactions. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  const syncAllConnections = async () => {
    if (!dateRange.start || !dateRange.end) {
      alert('Please select a date range first')
      return
    }

    if (connections.length === 0) {
      alert('No bank connections found. Please connect a bank account first.')
      return
    }

    setIsLoading(true)
    let totalSynced = 0
    let errors = 0

    try {
      // Sync all active connections sequentially
      for (const connection of connections) {
        if (connection.status === 'active') {
          try {
            const response = await fetch('/api/modules/budget-optimizer/plaid/sync-transactions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                bank_connection_id: connection.id,
                start_date: dateRange.start,
                end_date: dateRange.end,
              }),
            })

            if (!response.ok) {
              // Try to parse error response
              let errorData
              try {
                errorData = await response.json()
              } catch (parseError) {
                errorData = { error: `HTTP ${response.status}: ${response.statusText}` }
              }

              errors++
              const errorMessage =
                errorData.details ||
                errorData.message ||
                errorData.error ||
                `HTTP ${response.status} error`
              const plaidError = errorData.plaid_error

              console.error(`Failed to sync ${connection.institution_name}:`, errorMessage)
              if (plaidError) {
                console.error(`Plaid error details for ${connection.institution_name}:`, {
                  error_code: plaidError.error_code,
                  error_message: plaidError.error_message,
                  error_type: plaidError.error_type,
                  display_message: plaidError.display_message,
                  request_id: plaidError.request_id,
                })
              }
            } else {
              const data = await response.json()
              totalSynced += data.transactions_synced || 0
            }
          } catch (error: any) {
            errors++
            console.error(`Error syncing ${connection.institution_name}:`, error)
            console.error(`Error details:`, {
              message: error?.message,
              stack: error?.stack,
              name: error?.name,
            })
          }
        }
      }

      // Reload transactions and connections after all syncs complete
      await loadTransactions()
      await loadBankConnections()
      await loadNetWorthHistory()

      if (errors > 0) {
        alert(
          `✅ Synced ${totalSynced} new transactions from ${connections.length - errors} connection(s). ${errors} connection(s) had errors.`
        )
      } else {
        alert(`✅ Synced ${totalSynced} new transactions from ${connections.length} connection(s)`)
      }
    } catch (error) {
      console.error('Error syncing all connections:', error)
      alert('❌ Failed to sync transactions. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  const loadSavedAnalyses = async () => {
    try {
      const response = await fetch('/api/budget/analyses')
      if (!response.ok) return
      const data = await response.json()
      setSavedAnalyses((data.analyses || []) as SavedBudgetAnalysis[])
    } catch (error) {
      console.error('Error loading saved budget analyses:', error)
    }
  }

  const openSaveAnalysisModal = () => {
    if (!analysis) {
      alert('Run an analysis first before saving.')
      return
    }
    setSaveAnalysisName(`Analysis ${analysisDateRange.start} – ${analysisDateRange.end}`)
    setShowSaveAnalysisModal(true)
  }

  const saveAnalysisToLibrary = async () => {
    if (!analysis) return

    setSavingAnalysis(true)
    try {
      const response = await fetch('/api/budget/analyses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name:
            saveAnalysisName.trim() ||
            `Analysis ${analysisDateRange.start} – ${analysisDateRange.end}`,
          analysis_period_start: analysisDateRange.start,
          analysis_period_end: analysisDateRange.end,
          analysis,
          run_summary: analysisRunSummary,
          spending_summary: analysisSpendingSummary,
          period_net_worth: periodNetWorth,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        alert(formatBudgetSaveError(data))
        return
      }

      setShowSaveAnalysisModal(false)
      setSaveAnalysisName('')
      await loadSavedAnalyses()
      alert('Analysis saved.')
    } catch (error) {
      console.error('Error saving budget analysis:', error)
      alert('Failed to save analysis. Please try again.')
    } finally {
      setSavingAnalysis(false)
    }
  }

  const applySavedAnalysis = (saved: SavedBudgetAnalysis) => {
    const payload = saved.analysis_data
    if (payload?.analysis) {
      setAnalysis(normalizeBudgetAnalysis(payload.analysis) as BudgetAnalysis)
    }
    setAnalysisRunSummary(payload?.run_summary ?? null)
    setAnalysisSpendingSummary(payload?.spending_summary ?? null)
    setSavedPeriodNetWorth(parseNetWorthPeriodChange(payload?.period_net_worth))
    setAnalysisDateRange({
      start: saved.analysis_period_start,
      end: saved.analysis_period_end,
    })
    setActiveTab('analysis')
    setShowLoadAnalysisModal(false)
  }

  const deleteSavedAnalysis = async (analysisId: string) => {
    if (!confirm('Delete this saved analysis?')) return

    try {
      const response = await fetch(`/api/budget/analyses?id=${encodeURIComponent(analysisId)}`, {
        method: 'DELETE',
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        alert(data.error || 'Failed to delete saved analysis')
        return
      }
      setSavedAnalyses((prev) => prev.filter((item) => item.id !== analysisId))
    } catch (error) {
      console.error('Error deleting saved budget analysis:', error)
      alert('Failed to delete saved analysis.')
    }
  }

  const analyzeBudget = async () => {
    setIsLoading(true)
    try {
      const response = await fetch('/api/budget/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          start_date: analysisDateRange.start,
          end_date: analysisDateRange.end,
          analysis_type: 'comprehensive',
        }),
      })
      if (response.ok) {
        const data = await response.json()
        setAnalysis(normalizeBudgetAnalysis(data.analysis) as BudgetAnalysis)
        setAnalysisSpendingSummary(data.spending_summary ?? null)
        setSavedPeriodNetWorth(null)
        setAnalysisRunSummary({
          analysis_scope: {
            requested_start_date:
              data.analysis_scope?.requested_start_date ?? analysisDateRange.start,
            requested_end_date: data.analysis_scope?.requested_end_date ?? analysisDateRange.end,
            transactions_analyzed_count:
              data.analysis_scope?.transactions_analyzed_count ??
              data.spending_summary?.transaction_count ??
              0,
            earliest_transaction_date: data.analysis_scope?.earliest_transaction_date ?? null,
            latest_transaction_date: data.analysis_scope?.latest_transaction_date ?? null,
          },
          ai_usage: data.ai_usage ?? {
            model: '',
            input_tokens: null,
            output_tokens: null,
            total_tokens: null,
            cached_input_tokens: null,
          },
          verified_periods_applied: data.verified_periods_applied ?? [],
          ai_prompt_transactions_omitted_count: data.ai_prompt_transactions_omitted_count ?? 0,
        })
        setActiveTab('analysis')
      } else {
        const err = await response.json().catch(() => ({}))
        alert(err.error || err.details || 'Budget analysis failed')
      }
    } catch (error) {
      console.error('Error analyzing budget:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const deleteConnection = async (connectionId: string) => {
    if (
      !confirm(
        'Are you sure you want to disconnect this bank account? This will also delete all associated transaction data.'
      )
    ) {
      return
    }

    try {
      const response = await fetch(`/api/budget/connections?id=${connectionId}`, {
        method: 'DELETE',
      })
      if (response.ok) {
        await loadBankConnections()
        await loadTransactions()
      }
    } catch (error) {
      console.error('Error deleting connection:', error)
    }
  }

  const loadManualAccounts = async () => {
    try {
      const response = await fetch('/api/budget/manual-accounts')
      if (response.ok) {
        const data = await response.json()
        setManualAccounts(data.accounts || [])
      }
    } catch (error) {
      console.error('Error loading manual accounts:', error)
    }
  }

  const handleAddManualAccount = () => {
    setEditingAccount(null)
    setManualAccountForm({
      institution_name: '',
      account_name: '',
      account_type: 'investment',
      amount: '',
      notes: '',
    })
    setShowManualAccountModal(true)
  }

  const handleEditManualAccount = (account: ManualAccount) => {
    setEditingAccount(account)
    setManualAccountForm({
      institution_name: account.institution_name,
      account_name: account.account_name || '',
      account_type: account.account_type,
      amount: account.amount.toString(),
      notes: account.notes || '',
    })
    setShowManualAccountModal(true)
  }

  const handleSaveManualAccount = async () => {
    if (!manualAccountForm.institution_name || !manualAccountForm.amount) {
      alert('Please fill in name and amount')
      return
    }

    setIsLoading(true)
    try {
      const url = '/api/budget/manual-accounts'
      const method = editingAccount ? 'PUT' : 'POST'
      const body = editingAccount
        ? { id: editingAccount.id, ...manualAccountForm }
        : manualAccountForm

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      if (response.ok) {
        await loadManualAccounts()
        setShowManualAccountModal(false)
        setEditingAccount(null)
        setManualAccountForm({
          institution_name: '',
          account_name: '',
          account_type: 'investment',
          amount: '',
          notes: '',
        })
      } else {
        const error = await response.json()
        alert(error.error || 'Failed to save manual account')
      }
    } catch (error) {
      console.error('Error saving manual account:', error)
      alert('Failed to save manual account')
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteManualAccount = async (accountId: string) => {
    if (!confirm('Are you sure you want to delete this manual account?')) {
      return
    }

    try {
      const response = await fetch(`/api/budget/manual-accounts?id=${accountId}`, {
        method: 'DELETE',
      })
      if (response.ok) {
        await loadManualAccounts()
      }
    } catch (error) {
      console.error('Error deleting manual account:', error)
      alert('Failed to delete manual account')
    }
  }

  const loadExpectedIncome = async () => {
    try {
      const response = await fetch('/api/budget/expected-income')
      if (response.ok) {
        const data = await response.json()
        setExpectedIncome(data.income || [])
      }
    } catch (error) {
      console.error('Error loading expected income:', error)
    }
  }

  const loadExpectedExpenses = async () => {
    try {
      const response = await fetch('/api/budget/expected-expenses')
      if (response.ok) {
        const data = await response.json()
        setExpectedExpenses(data.expenses || [])
      }
    } catch (error) {
      console.error('Error loading expected expenses:', error)
    }
  }

  const handleAddIncome = () => {
    setEditingIncome(null)
    setIncomeForm({
      category: '',
      amount: '',
      frequency: 'monthly',
      notes: '',
    })
    setShowIncomeModal(true)
  }

  const handleEditIncome = (income: ExpectedIncome) => {
    setEditingIncome(income)
    setIncomeForm({
      category: income.category,
      amount: income.amount.toString(),
      frequency: income.frequency,
      notes: income.notes || '',
    })
    setShowIncomeModal(true)
  }

  const handleSaveIncome = async () => {
    if (!incomeForm.category || !incomeForm.amount) {
      alert('Please fill in category and amount')
      return
    }

    setIsLoading(true)
    try {
      const url = '/api/budget/expected-income'
      const method = editingIncome ? 'PUT' : 'POST'
      const body = editingIncome ? { id: editingIncome.id, ...incomeForm } : incomeForm

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      if (response.ok) {
        await loadExpectedIncome()
        setShowIncomeModal(false)
        setEditingIncome(null)
        setIncomeForm({
          category: '',
          amount: '',
          frequency: 'monthly',
          notes: '',
        })
      } else {
        const error = await response.json()
        alert(error.error || 'Failed to save expected income')
      }
    } catch (error) {
      console.error('Error saving expected income:', error)
      alert('Failed to save expected income')
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteIncome = async (incomeId: string) => {
    if (!confirm('Are you sure you want to delete this expected income?')) {
      return
    }

    try {
      const response = await fetch(`/api/budget/expected-income?id=${incomeId}`, {
        method: 'DELETE',
      })
      if (response.ok) {
        await loadExpectedIncome()
      }
    } catch (error) {
      console.error('Error deleting expected income:', error)
      alert('Failed to delete expected income')
    }
  }

  const handleAddExpense = () => {
    setEditingExpense(null)
    setExpenseForm({
      category: '',
      amount: '',
      frequency: 'monthly',
      notes: '',
    })
    setShowExpenseModal(true)
  }

  const handleEditExpense = (expense: ExpectedExpense) => {
    setEditingExpense(expense)
    setExpenseForm({
      category: expense.category,
      amount: expense.amount.toString(),
      frequency: expense.frequency,
      notes: expense.notes || '',
    })
    setShowExpenseModal(true)
  }

  const handleSaveExpense = async () => {
    if (!expenseForm.category || !expenseForm.amount) {
      alert('Please fill in category and amount')
      return
    }

    setIsLoading(true)
    try {
      const url = '/api/budget/expected-expenses'
      const method = editingExpense ? 'PUT' : 'POST'
      const body = editingExpense ? { id: editingExpense.id, ...expenseForm } : expenseForm

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      if (response.ok) {
        await loadExpectedExpenses()
        setShowExpenseModal(false)
        setEditingExpense(null)
        setExpenseForm({
          category: '',
          amount: '',
          frequency: 'monthly',
          notes: '',
        })
      } else {
        const error = await response.json()
        alert(error.error || 'Failed to save expected expense')
      }
    } catch (error) {
      console.error('Error saving expected expense:', error)
      alert('Failed to save expected expense')
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteExpense = async (expenseId: string) => {
    if (!confirm('Are you sure you want to delete this expected expense?')) {
      return
    }

    try {
      const response = await fetch(`/api/budget/expected-expenses?id=${expenseId}`, {
        method: 'DELETE',
      })
      if (response.ok) {
        await loadExpectedExpenses()
      }
    } catch (error) {
      console.error('Error deleting expected expense:', error)
      alert('Failed to delete expected expense')
    }
  }

  const loadPotentialIncome = async () => {
    try {
      const response = await fetch('/api/budget/potential-income')
      if (response.ok) {
        const data = await response.json()
        setPotentialIncome(data.income || [])
      }
    } catch (error) {
      console.error('Error loading potential income:', error)
    }
  }

  const loadPotentialExpenses = async () => {
    try {
      const response = await fetch('/api/budget/potential-expenses')
      if (response.ok) {
        const data = await response.json()
        setPotentialExpenses(data.expenses || [])
      }
    } catch (error) {
      console.error('Error loading potential expenses:', error)
    }
  }

  const potentialMonthLabel = (monthsOut: number) => {
    if (monthsOut === 1) return 'Within ~1 month'
    if (monthsOut === 2) return 'Within ~2 months'
    return 'Within ~3 months'
  }

  const buildPromotedNotes = (item: PotentialItem) => {
    const horizon = potentialMonthLabel(item.months_out)
    const base = item.notes?.trim() || ''
    const suffix = `Promoted from potential (${horizon}).`
    return base ? `${base} ${suffix}` : suffix
  }

  const handleAcceptPotentialIncome = async (item: PotentialItem) => {
    setPotentialActionId(`income-accept-${item.id}`)
    try {
      const incomeRes = await fetch('/api/budget/expected-income', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: item.category,
          amount: item.amount,
          frequency: 'one-time',
          notes: buildPromotedNotes(item),
        }),
      })
      if (!incomeRes.ok) {
        const error = await incomeRes.json()
        alert(error.details || error.error || 'Failed to add to expected income')
        return
      }

      const deactivateRes = await fetch('/api/budget/potential-income', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, is_active: false }),
      })
      if (!deactivateRes.ok) {
        alert('Added to expected income, but failed to remove from potential list.')
      }

      await loadExpectedIncome()
      await loadPotentialIncome()
    } catch (error) {
      console.error('Error accepting potential income:', error)
      alert('Failed to add to expected income')
    } finally {
      setPotentialActionId(null)
    }
  }

  const handleDismissPotentialIncome = async (item: PotentialItem) => {
    setPotentialActionId(`income-dismiss-${item.id}`)
    try {
      const response = await fetch('/api/budget/potential-income', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, is_active: false }),
      })
      if (response.ok) {
        await loadPotentialIncome()
      } else {
        const error = await response.json()
        alert(error.details || error.error || 'Failed to dismiss potential income')
      }
    } catch (error) {
      console.error('Error dismissing potential income:', error)
      alert('Failed to dismiss potential income')
    } finally {
      setPotentialActionId(null)
    }
  }

  const handleAcceptPotentialExpense = async (item: PotentialItem) => {
    setPotentialActionId(`expense-accept-${item.id}`)
    try {
      const expenseRes = await fetch('/api/budget/expected-expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: item.category,
          amount: item.amount,
          frequency: 'one-time',
          notes: buildPromotedNotes(item),
        }),
      })
      if (!expenseRes.ok) {
        const error = await expenseRes.json()
        alert(error.details || error.error || 'Failed to add to expected spending')
        return
      }

      const deactivateRes = await fetch('/api/budget/potential-expenses', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, is_active: false }),
      })
      if (!deactivateRes.ok) {
        alert('Added to expected spending, but failed to remove from potential list.')
      }

      await loadExpectedExpenses()
      await loadPotentialExpenses()
    } catch (error) {
      console.error('Error accepting potential expense:', error)
      alert('Failed to add to expected spending')
    } finally {
      setPotentialActionId(null)
    }
  }

  const handleDismissPotentialExpense = async (item: PotentialItem) => {
    setPotentialActionId(`expense-dismiss-${item.id}`)
    try {
      const response = await fetch('/api/budget/potential-expenses', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, is_active: false }),
      })
      if (response.ok) {
        await loadPotentialExpenses()
      } else {
        const error = await response.json()
        alert(error.details || error.error || 'Failed to dismiss potential spending')
      }
    } catch (error) {
      console.error('Error dismissing potential expense:', error)
      alert('Failed to dismiss potential spending')
    } finally {
      setPotentialActionId(null)
    }
  }

  const handleAddPotentialIncome = () => {
    setEditingPotentialIncome(null)
    setPotentialIncomeForm({ category: '', amount: '', months_out: 1, notes: '' })
    setShowPotentialIncomeModal(true)
  }

  const handleEditPotentialIncome = (item: PotentialItem) => {
    setEditingPotentialIncome(item)
    setPotentialIncomeForm({
      category: item.category,
      amount: item.amount.toString(),
      months_out: item.months_out,
      notes: item.notes || '',
    })
    setShowPotentialIncomeModal(true)
  }

  const handleSavePotentialIncome = async () => {
    if (!potentialIncomeForm.category || !potentialIncomeForm.amount) {
      alert('Please fill in category and amount')
      return
    }

    setIsLoading(true)
    try {
      const url = '/api/budget/potential-income'
      const method = editingPotentialIncome ? 'PUT' : 'POST'
      const body = editingPotentialIncome
        ? { id: editingPotentialIncome.id, ...potentialIncomeForm }
        : potentialIncomeForm

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      if (response.ok) {
        await loadPotentialIncome()
        setShowPotentialIncomeModal(false)
        setEditingPotentialIncome(null)
        setPotentialIncomeForm({ category: '', amount: '', months_out: 1, notes: '' })
      } else {
        const error = await response.json()
        alert(error.details || error.error || 'Failed to save potential income')
      }
    } catch (error) {
      console.error('Error saving potential income:', error)
      alert('Failed to save potential income')
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeletePotentialIncome = async (id: string) => {
    if (!confirm('Delete this potential income item?')) return
    try {
      const response = await fetch(`/api/budget/potential-income?id=${id}`, { method: 'DELETE' })
      if (response.ok) await loadPotentialIncome()
    } catch (error) {
      console.error('Error deleting potential income:', error)
      alert('Failed to delete potential income')
    }
  }

  const handleAddPotentialExpense = () => {
    setEditingPotentialExpense(null)
    setPotentialExpenseForm({ category: '', amount: '', months_out: 1, notes: '' })
    setShowPotentialExpenseModal(true)
  }

  const handleEditPotentialExpense = (item: PotentialItem) => {
    setEditingPotentialExpense(item)
    setPotentialExpenseForm({
      category: item.category,
      amount: item.amount.toString(),
      months_out: item.months_out,
      notes: item.notes || '',
    })
    setShowPotentialExpenseModal(true)
  }

  const handleSavePotentialExpense = async () => {
    if (!potentialExpenseForm.category || !potentialExpenseForm.amount) {
      alert('Please fill in category and amount')
      return
    }

    setIsLoading(true)
    try {
      const url = '/api/budget/potential-expenses'
      const method = editingPotentialExpense ? 'PUT' : 'POST'
      const body = editingPotentialExpense
        ? { id: editingPotentialExpense.id, ...potentialExpenseForm }
        : potentialExpenseForm

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      if (response.ok) {
        await loadPotentialExpenses()
        setShowPotentialExpenseModal(false)
        setEditingPotentialExpense(null)
        setPotentialExpenseForm({ category: '', amount: '', months_out: 1, notes: '' })
      } else {
        const error = await response.json()
        alert(error.details || error.error || 'Failed to save potential expense')
      }
    } catch (error) {
      console.error('Error saving potential expense:', error)
      alert('Failed to save potential expense')
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeletePotentialExpense = async (id: string) => {
    if (!confirm('Delete this potential expense item?')) return
    try {
      const response = await fetch(`/api/budget/potential-expenses?id=${id}`, { method: 'DELETE' })
      if (response.ok) await loadPotentialExpenses()
    } catch (error) {
      console.error('Error deleting potential expense:', error)
      alert('Failed to delete potential expense')
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount)
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'budget-analysis-score-low'
      case 'medium':
        return 'budget-analysis-score-mid'
      case 'low':
        return 'budget-analysis-score-high'
      default:
        return 'budget-analysis-badge'
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="container mx-auto px-6 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <Link href="/modules">
                <button className="inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 hover:text-accent-foreground h-9 rounded-md px-3 hover:bg-gray-100">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Stacks
                </button>
              </Link>
              <div>
                <h1 className="text-3xl font-bold text-black flex items-center">
                  <PiggyBank className="h-8 w-8 mr-3 text-blue-600" />
                  Budget Master
                </h1>
                <p className="text-sm text-gray-600">
                  AI-powered budget analysis and financial optimization with secure bank integration
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              <button
                onClick={() => {
                  setCashFlowReview(null)
                  setActiveTab('settings')
                }}
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-gray-300 bg-white hover:bg-gray-50 h-9 rounded-md px-3"
              >
                <Settings className="h-4 w-4" />
                Settings
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8">
        {/* Navigation Tabs */}
        <div className="bg-white rounded-lg border border-gray-200 mb-6">
          <div className="border-b border-gray-200">
            <nav className="flex flex-wrap gap-x-6 px-6">
              {[
                { id: 'overview', label: 'Overview', icon: BarChart3 },
                { id: 'income-expenses', label: 'Income & Spending', icon: DollarSign },
                { id: 'transactions', label: 'Transactions', icon: CreditCard },
                { id: 'analysis', label: 'AI Analysis', icon: Brain },
                { id: 'tax-advisor', label: 'Tax Advisor', icon: FileText },
                { id: 'settings', label: 'Settings', icon: Settings },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => {
                    if (id !== 'transactions') setCashFlowReview(null)
                    setActiveTab(id as typeof activeTab)
                  }}
                  className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm ${
                    activeTab === id
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          </div>
        </div>

        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <WeeklyCashFlow onReview={openCashFlowTransactions} onPlan={openCashFlowPlanning} />
            {/* Summary Section */}
            {(connections.length > 0 || manualAccounts.length > 0) && (
              <div className="bg-gradient-to-r from-[hsl(var(--brand-gold-50))] to-[hsl(var(--brand-gold-100))] rounded-lg border border-blue-200 p-6">
                <h2 className="text-xl font-semibold mb-4 flex items-center">
                  <BarChart3 className="h-5 w-5 mr-2" />
                  Summary
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(() => {
                    // Calculate total cash from all bank connections
                    let totalCashFromBanks = 0
                    connections.forEach((connection) => {
                      const cashAccounts = connection.bank_accounts.filter(
                        (acc) =>
                          acc.type === 'depository' ||
                          acc.subtype === 'checking' ||
                          acc.subtype === 'savings'
                      )
                      totalCashFromBanks += cashAccounts.reduce(
                        (sum, acc) => sum + (acc.current_balance || 0),
                        0
                      )

                      // Add credit card overpayments (negative balances) to cash
                      const creditAccounts = connection.bank_accounts.filter(
                        (acc) => acc.type === 'credit' || acc.subtype === 'credit_card'
                      )
                      creditAccounts.forEach((acc) => {
                        const current = acc.current_balance || 0
                        if (current < 0) {
                          totalCashFromBanks += Math.abs(current)
                        }
                      })
                    })

                    // Calculate total cash from manual entries (positive investments, assets, and other)
                    const totalCashFromManual = manualAccounts.reduce((sum, acc) => {
                      if (
                        (acc.account_type === 'investment' ||
                          acc.account_type === 'asset' ||
                          acc.account_type === 'other') &&
                        acc.amount > 0
                      ) {
                        return sum + acc.amount
                      }
                      return sum
                    }, 0)

                    const totalCash = totalCashFromBanks + totalCashFromManual

                    // Calculate total owed from all bank connections
                    let totalOwedFromBanks = 0
                    let totalCreditLimit = 0

                    connections.forEach((connection) => {
                      const creditAccounts = connection.bank_accounts.filter(
                        (acc) => acc.type === 'credit' || acc.subtype === 'credit_card'
                      )

                      creditAccounts.forEach((acc) => {
                        const current = acc.current_balance || 0
                        const available = acc.available_balance || 0

                        if (current > 0) {
                          totalOwedFromBanks += current
                          totalCreditLimit += available + current
                        } else if (current === 0) {
                          totalCreditLimit += available
                        } else {
                          totalCreditLimit += available
                        }
                      })
                    })

                    // Calculate total owed from manual entries (loans and negative amounts)
                    const totalOwedFromManual = manualAccounts.reduce((sum, acc) => {
                      if (acc.account_type === 'loan' || acc.amount < 0) {
                        return sum + Math.abs(acc.amount)
                      }
                      return sum
                    }, 0)

                    const totalOwed = totalOwedFromBanks + totalOwedFromManual

                    return (
                      <>
                        <div className="bg-white rounded-lg p-4 border border-gray-200">
                          <div className="text-sm text-gray-600 mb-1">Total Cash</div>
                          <div className="text-2xl font-bold text-green-600">
                            {formatCurrency(totalCash)}
                          </div>
                        </div>
                        <div className="bg-white rounded-lg p-4 border border-gray-200">
                          <div className="text-sm text-gray-600 mb-1">Total Owed</div>
                          <div className="text-2xl font-bold text-red-600">
                            {formatCurrency(totalOwed)}
                          </div>
                        </div>
                        <div className="bg-white rounded-lg p-4 border border-gray-200">
                          <div className="text-sm text-gray-600 mb-1">Total Credit Limit</div>
                          <div className="text-2xl font-bold text-blue-600">
                            {formatCurrency(totalCreditLimit)}
                          </div>
                        </div>
                      </>
                    )
                  })()}
                </div>

                <div className="mt-6 pt-6 border-t border-blue-100">
                  <h3 className="text-lg font-semibold text-gray-900 mb-1 flex items-center gap-2">
                    <TrendingUp className="h-5 w-5 text-indigo-600" />
                    Net worth over time
                  </h3>
                  <p className="text-sm text-gray-600 mb-4">
                    Estimated trend from your synced transactions and current balances (same basis
                    as the summary cards above).
                  </p>
                  <NetWorthOverTimeChart
                    points={netWorthPoints}
                    firstConnectionDate={netWorthFirstConnection}
                    loading={netWorthLoading}
                  />
                </div>
              </div>
            )}

            {/* Bank Connections */}
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold flex items-center">
                  <Building2 className="h-5 w-5 mr-2" />
                  Bank Connections
                </h2>
                <ConnectBankButton
                  onSuccess={handleBankConnectionSuccess}
                  onError={handleBankConnectionError}
                  variant="default"
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                />
              </div>

              {connections.length === 0 ? (
                <div className="text-center py-8">
                  <Building2 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">
                    No Bank Accounts Connected
                  </h3>
                  <p className="text-gray-600 mb-4">
                    Connect your bank account to start tracking your spending and get AI-powered
                    budget insights.
                  </p>
                  <ConnectBankButton
                    onSuccess={handleBankConnectionSuccess}
                    onError={handleBankConnectionError}
                    variant="default"
                    size="lg"
                    className="bg-blue-600 hover:bg-blue-700 text-white mx-auto"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Connect Your First Bank Account</span>
                  </ConnectBankButton>
                </div>
              ) : (
                <div className="space-y-4">
                  {connections.map((connection) => (
                    <div key={connection.id} className="border border-gray-200 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center space-x-3">
                          <Building2 className="h-8 w-8 text-blue-600" />
                          <div>
                            <h3 className="font-semibold">{connection.institution_name}</h3>
                            <p className="text-sm text-gray-600">
                              Connected {new Date(connection.created_at).toLocaleDateString()}
                              {connection.last_sync_at && (
                                <span>
                                  {' '}
                                  • Last synced{' '}
                                  {new Date(connection.last_sync_at).toLocaleDateString()}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <span
                            className={`px-2 py-1 text-xs rounded-full ${
                              connection.status === 'active'
                                ? 'bg-green-100 text-green-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {connection.status}
                          </span>
                          <button
                            onClick={() => syncTransactions(connection.id)}
                            disabled={isLoading}
                            className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded"
                          >
                            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                          </button>
                          <button
                            onClick={() => deleteConnection(connection.id)}
                            className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
                        {connection.bank_accounts.map((account) => (
                          <div key={account.id} className="bg-gray-50 rounded-lg p-3">
                            <div className="flex items-center justify-between mb-2">
                              <h4 className="font-medium text-sm">{account.name}</h4>
                              <span className="text-xs text-gray-500 capitalize">
                                {account.type}
                              </span>
                            </div>
                            <div className="text-lg font-semibold">
                              {formatCurrency(account.current_balance || 0)}
                            </div>
                            {account.available_balance !== account.current_balance && (
                              <div className="text-xs text-gray-600">
                                Available: {formatCurrency(account.available_balance || 0)}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Summary totals */}
                      <div className="mt-4 pt-4 border-t border-gray-200 flex flex-wrap gap-4 text-sm">
                        {(() => {
                          // Calculate total cash (checking/savings accounts + credit card overpayments)
                          const cashAccounts = connection.bank_accounts.filter(
                            (acc) =>
                              acc.type === 'depository' ||
                              acc.subtype === 'checking' ||
                              acc.subtype === 'savings'
                          )
                          let totalCash = cashAccounts.reduce(
                            (sum, acc) => sum + (acc.current_balance || 0),
                            0
                          )

                          // Calculate total owed and credit limit (credit card accounts)
                          // IMPORTANT: For credit cards:
                          // - Positive balance = amount owed (debt)
                          // - Negative balance = overpayment/credit (counts as cash)
                          const creditAccounts = connection.bank_accounts.filter(
                            (acc) => acc.type === 'credit' || acc.subtype === 'credit_card'
                          )

                          let totalOwed = 0
                          let totalCreditLimit = 0

                          creditAccounts.forEach((acc) => {
                            const current = acc.current_balance || 0
                            const available = acc.available_balance || 0

                            if (current > 0) {
                              // Positive balance = debt/owed (e.g., $2200 owed)
                              totalOwed += current
                              // Credit limit = available credit + amount owed
                              totalCreditLimit += available + current
                            } else if (current < 0) {
                              // Negative balance = overpayment/credit (e.g., -$80 = $80 cash/credit)
                              totalCash += Math.abs(current)
                              // Credit limit = available (which already includes the credit)
                              totalCreditLimit += available
                            } else {
                              // Zero balance
                              totalCreditLimit += available
                            }
                          })

                          return (
                            <>
                              {(cashAccounts.length > 0 ||
                                creditAccounts.some((acc) => (acc.current_balance || 0) < 0)) && (
                                <div className="flex items-center space-x-2">
                                  <span className="text-gray-600 font-medium">Cash:</span>
                                  <span className="text-green-600 font-semibold">
                                    {formatCurrency(totalCash)}
                                  </span>
                                </div>
                              )}
                              {creditAccounts.length > 0 && (
                                <div className="flex items-center space-x-2">
                                  <span className="text-gray-600 font-medium">Owed:</span>
                                  <span className="text-red-600 font-semibold">
                                    {formatCurrency(totalOwed)}
                                  </span>
                                </div>
                              )}
                              {creditAccounts.length > 0 && (
                                <div className="flex items-center space-x-2">
                                  <span className="text-gray-600 font-medium">Credit Limit:</span>
                                  <span className="text-blue-600 font-semibold">
                                    {formatCurrency(totalCreditLimit)}
                                  </span>
                                </div>
                              )}
                            </>
                          )
                        })()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Manual Entry Section */}
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold flex items-center">
                  <PiggyBank className="h-5 w-5 mr-2" />
                  Manual Entry
                </h2>
                <button
                  onClick={handleAddManualAccount}
                  className="inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-gray-300 bg-white hover:bg-gray-50 h-9 rounded-md px-3"
                >
                  <Plus className="h-4 w-4" />
                  Add Entry
                </button>
              </div>

              {manualAccounts.length === 0 ? (
                <div className="text-center py-8">
                  <PiggyBank className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">
                    No Manual Accounts Added
                  </h3>
                  <p className="text-gray-600 mb-4">
                    Add accounts that aren't connected via Plaid, such as investment accounts,
                    loans, or other assets.
                  </p>
                  <button
                    onClick={handleAddManualAccount}
                    className="inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-blue-600 hover:bg-blue-700 text-white h-9 rounded-md px-4"
                  >
                    <Plus className="h-4 w-4" />
                    Add Your First Manual Account
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {manualAccounts.map((account) => (
                    <div
                      key={account.id}
                      className="border border-gray-200 rounded-lg p-4 flex items-center justify-between hover:bg-gray-50"
                    >
                      <div className="flex-1">
                        <div className="flex items-center space-x-2 mb-1">
                          <h3 className="font-semibold">{account.institution_name}</h3>
                          {account.account_name && (
                            <span className="text-sm text-gray-500">• {account.account_name}</span>
                          )}
                          <span
                            className={`px-2 py-1 text-xs rounded-full capitalize ${
                              account.account_type === 'investment'
                                ? 'bg-purple-100 text-purple-800'
                                : account.account_type === 'loan'
                                  ? 'bg-red-100 text-red-800'
                                  : account.account_type === 'asset'
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-gray-100 text-gray-800'
                            }`}
                          >
                            {account.account_type}
                          </span>
                        </div>
                        <div
                          className={`text-lg font-semibold ${
                            account.amount < 0 ? 'text-red-600' : 'text-green-600'
                          }`}
                        >
                          {formatCurrency(account.amount)}
                        </div>
                        {account.notes && (
                          <p className="text-sm text-gray-600 mt-1">{account.notes}</p>
                        )}
                      </div>
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => handleEditManualAccount(account)}
                          className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded"
                        >
                          <Edit className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteManualAccount(account.id)}
                          className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Actions */}
            {connections.length > 0 && (
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h2 className="text-xl font-semibold mb-4 flex items-center">
                  <Zap className="h-5 w-5 mr-2" />
                  Quick Actions
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <button
                    onClick={loadTransactions}
                    disabled={isLoading}
                    className="flex items-center space-x-3 p-4 border border-gray-200 rounded-lg hover:bg-gray-50"
                  >
                    <CreditCard className="h-6 w-6 text-blue-600" />
                    <div className="text-left">
                      <h3 className="font-medium">View Transactions</h3>
                      <p className="text-sm text-gray-600">See your recent spending</p>
                    </div>
                  </button>

                  <button
                    onClick={analyzeBudget}
                    disabled={isLoading}
                    className="flex items-center space-x-3 p-4 border border-gray-200 rounded-lg hover:bg-gray-50"
                  >
                    <Brain className="h-6 w-6 text-purple-600" />
                    <div className="text-left">
                      <h3 className="font-medium">AI Analysis</h3>
                      <p className="text-sm text-gray-600">
                        CPA, advisor, and profitability review
                      </p>
                    </div>
                  </button>

                  <button
                    onClick={() => setActiveTab('settings')}
                    className="flex items-center space-x-3 p-4 border border-gray-200 rounded-lg hover:bg-gray-50"
                  >
                    <Settings className="h-6 w-6 text-gray-600" />
                    <div className="text-left">
                      <h3 className="font-medium">Budget Settings</h3>
                      <p className="text-sm text-gray-600">Configure categories</p>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Income & Spending Tab */}
        {activeTab === 'income-expenses' && (
          <div className="space-y-6">
            {/* Expected Income Section */}
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h2
                  id="budget-expected-income-heading"
                  tabIndex={-1}
                  className="text-xl font-semibold flex items-center"
                >
                  <TrendingUp className="h-5 w-5 mr-2 text-green-600" />
                  Expected Income
                </h2>
                <button
                  onClick={handleAddIncome}
                  className="inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-gray-300 bg-white hover:bg-gray-50 h-9 rounded-md px-3"
                >
                  <Plus className="h-4 w-4" />
                  Add Income
                </button>
              </div>

              {expectedIncome.length === 0 ? (
                <div className="text-center py-8">
                  <TrendingUp className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Expected Income</h3>
                  <p className="text-gray-600 mb-4">
                    Add your expected income sources to track your budget planning.
                  </p>
                  <button
                    onClick={handleAddIncome}
                    className="inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-blue-600 hover:bg-blue-700 text-white h-9 rounded-md px-4"
                  >
                    <Plus className="h-4 w-4" />
                    Add Your First Income Source
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {expectedIncome
                    .filter((inc) => inc.is_active)
                    .map((income) => {
                      const monthlyAmount = budgetMonthlyEquivalent(income.amount, income.frequency)

                      return (
                        <div
                          key={income.id}
                          className="border border-gray-200 rounded-lg p-4 flex items-center justify-between hover:bg-gray-50"
                        >
                          <div className="flex-1">
                            <div className="flex items-center space-x-2 mb-1">
                              <h3 className="font-semibold">{income.category}</h3>
                              <span className="px-2 py-1 text-xs rounded-full bg-gray-100 text-gray-800 capitalize">
                                {income.frequency}
                              </span>
                            </div>
                            <div className="flex items-center space-x-4">
                              <div>
                                <span className="text-sm text-gray-600">Amount:</span>
                                <span className="text-lg font-semibold text-green-600 ml-2">
                                  {formatCurrency(income.amount)}
                                </span>
                              </div>
                              {income.frequency !== 'monthly' && (
                                <div>
                                  <span className="text-sm text-gray-600">Monthly:</span>
                                  <span className="text-sm font-medium text-gray-700 ml-2">
                                    {formatCurrency(monthlyAmount)}
                                  </span>
                                </div>
                              )}
                            </div>
                            {income.notes && (
                              <p className="text-sm text-gray-600 mt-1">{income.notes}</p>
                            )}
                          </div>
                          <div className="flex items-center space-x-2">
                            <button
                              onClick={() => handleEditIncome(income)}
                              className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteIncome(income.id)}
                              className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                </div>
              )}

              {/* Total Expected Income */}
              {expectedIncome.filter((inc) => inc.is_active).length > 0 && (
                <div className="mt-6 pt-4 border-t border-gray-200">
                  <div className="flex justify-between items-center">
                    <span className="text-lg font-semibold">Total Monthly Income:</span>
                    <span className="text-2xl font-bold text-green-600">
                      {formatCurrency(totalMonthlyIncome)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Expected Expenses Section */}
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h2
                  id="budget-expected-expense-heading"
                  tabIndex={-1}
                  className="text-xl font-semibold flex items-center"
                >
                  <TrendingDown className="h-5 w-5 mr-2 text-red-600" />
                  Expected Expenses
                </h2>
                <button
                  onClick={handleAddExpense}
                  className="inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-gray-300 bg-white hover:bg-gray-50 h-9 rounded-md px-3"
                >
                  <Plus className="h-4 w-4" />
                  Add Expense
                </button>
              </div>

              {expectedExpenses.length === 0 ? (
                <div className="text-center py-8">
                  <TrendingDown className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Expected Expenses</h3>
                  <p className="text-gray-600 mb-4">
                    Add your expected expenses to track your budget planning. Categories align with
                    TurboTax business expense categories.
                  </p>
                  <button
                    onClick={handleAddExpense}
                    className="inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-blue-600 hover:bg-blue-700 text-white h-9 rounded-md px-4"
                  >
                    <Plus className="h-4 w-4" />
                    Add Your First Expense
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {expectedExpenses
                    .filter((exp) => exp.is_active)
                    .map((expense) => {
                      const monthlyAmount = budgetMonthlyEquivalent(
                        expense.amount,
                        expense.frequency
                      )

                      return (
                        <div
                          key={expense.id}
                          className="border border-gray-200 rounded-lg p-4 flex items-center justify-between hover:bg-gray-50"
                        >
                          <div className="flex-1">
                            <div className="flex items-center space-x-2 mb-1">
                              <h3 className="font-semibold">{expense.category}</h3>
                              <span className="px-2 py-1 text-xs rounded-full bg-gray-100 text-gray-800 capitalize">
                                {expense.frequency}
                              </span>
                            </div>
                            <div className="flex items-center space-x-4">
                              <div>
                                <span className="text-sm text-gray-600">Amount:</span>
                                <span className="text-lg font-semibold text-red-600 ml-2">
                                  {formatCurrency(expense.amount)}
                                </span>
                              </div>
                              {expense.frequency !== 'monthly' && (
                                <div>
                                  <span className="text-sm text-gray-600">Monthly:</span>
                                  <span className="text-sm font-medium text-gray-700 ml-2">
                                    {formatCurrency(monthlyAmount)}
                                  </span>
                                </div>
                              )}
                            </div>
                            {expense.notes && (
                              <p className="text-sm text-gray-600 mt-1">{expense.notes}</p>
                            )}
                          </div>
                          <div className="flex items-center space-x-2">
                            <button
                              onClick={() => handleEditExpense(expense)}
                              className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteExpense(expense.id)}
                              className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                </div>
              )}

              {/* Total Expected Expenses */}
              {expectedExpenses.filter((exp) => exp.is_active).length > 0 && (
                <div className="mt-6 pt-4 border-t border-gray-200">
                  <div className="flex justify-between items-center">
                    <span className="text-lg font-semibold">Total Monthly Expenses:</span>
                    <span className="text-2xl font-bold text-red-600">
                      {formatCurrency(totalMonthlyExpenses)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Potential Income & Spending (1–3 months) */}
            <div className="bg-white rounded-lg border border-amber-200 p-6">
              <div className="mb-6">
                <h2 className="text-xl font-semibold flex items-center">
                  <Calendar className="h-5 w-5 mr-2 text-amber-600" />
                  Potential (next 1–3 months)
                </h2>
                <p className="text-sm text-gray-600 mt-1">
                  Track income and spending that might happen soon but isn&apos;t in your expected
                  budget yet. Use{' '}
                  <span className="inline-flex items-center text-green-700 font-medium">
                    <Check className="h-3.5 w-3.5 mr-0.5" aria-hidden />
                    check
                  </span>{' '}
                  to add to expected income or spending, or{' '}
                  <span className="inline-flex items-center text-red-700 font-medium">
                    <X className="h-3.5 w-3.5 mr-0.5" aria-hidden />X
                  </span>{' '}
                  to dismiss.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Potential Income */}
                <div className="border border-green-100 rounded-lg p-4 bg-green-50/40">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold text-green-800 flex items-center">
                      <TrendingUp className="h-4 w-4 mr-1" />
                      Potential Income
                    </h3>
                    <button
                      onClick={handleAddPotentialIncome}
                      className="inline-flex items-center gap-1 text-sm border border-green-200 bg-white hover:bg-green-50 h-8 rounded-md px-2"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  </div>
                  {potentialIncome.filter((item) => item.is_active).length === 0 ? (
                    <p className="text-sm text-gray-500 py-4 text-center">
                      No potential income added yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {potentialIncome
                        .filter((item) => item.is_active)
                        .map((item) => (
                          <div
                            key={item.id}
                            className="bg-white border border-green-100 rounded-lg p-3 flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 mb-1">
                                <span className="font-medium text-gray-900">{item.category}</span>
                                <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                                  {potentialMonthLabel(item.months_out)}
                                </span>
                              </div>
                              <span className="text-lg font-semibold text-green-700">
                                {formatCurrency(item.amount)}
                              </span>
                              {item.notes && (
                                <p className="text-xs text-gray-600 mt-1">{item.notes}</p>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => handleAcceptPotentialIncome(item)}
                                disabled={potentialActionId !== null}
                                className="p-1.5 text-green-600 hover:text-green-800 hover:bg-green-100 rounded disabled:opacity-50"
                                title="Add to expected income"
                                aria-label={`Add ${item.category} to expected income`}
                              >
                                {potentialActionId === `income-accept-${item.id}` ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Check className="h-4 w-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDismissPotentialIncome(item)}
                                disabled={potentialActionId !== null}
                                className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-100 rounded disabled:opacity-50"
                                title="Dismiss without adding"
                                aria-label={`Dismiss ${item.category}`}
                              >
                                {potentialActionId === `income-dismiss-${item.id}` ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <X className="h-4 w-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEditPotentialIncome(item)}
                                disabled={potentialActionId !== null}
                                className="p-1.5 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded disabled:opacity-50"
                                title="Edit"
                              >
                                <Edit className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePotentialIncome(item.id)}
                                disabled={potentialActionId !== null}
                                className="p-1.5 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded disabled:opacity-50"
                                title="Delete permanently"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                  {potentialIncome.filter((item) => item.is_active).length > 0 && (
                    <div className="mt-3 pt-3 border-t border-green-200 flex justify-between text-sm font-semibold text-green-800">
                      <span>Total potential income</span>
                      <span>{formatCurrency(totalPotentialIncome)}</span>
                    </div>
                  )}
                </div>

                {/* Potential Spending */}
                <div className="border border-red-100 rounded-lg p-4 bg-red-50/40">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold text-red-800 flex items-center">
                      <TrendingDown className="h-4 w-4 mr-1" />
                      Potential Spending
                    </h3>
                    <button
                      onClick={handleAddPotentialExpense}
                      className="inline-flex items-center gap-1 text-sm border border-red-200 bg-white hover:bg-red-50 h-8 rounded-md px-2"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  </div>
                  {potentialExpenses.filter((item) => item.is_active).length === 0 ? (
                    <p className="text-sm text-gray-500 py-4 text-center">
                      No potential spending added yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {potentialExpenses
                        .filter((item) => item.is_active)
                        .map((item) => (
                          <div
                            key={item.id}
                            className="bg-white border border-red-100 rounded-lg p-3 flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 mb-1">
                                <span className="font-medium text-gray-900">{item.category}</span>
                                <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                                  {potentialMonthLabel(item.months_out)}
                                </span>
                              </div>
                              <span className="text-lg font-semibold text-red-700">
                                {formatCurrency(item.amount)}
                              </span>
                              {item.notes && (
                                <p className="text-xs text-gray-600 mt-1">{item.notes}</p>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => handleAcceptPotentialExpense(item)}
                                disabled={potentialActionId !== null}
                                className="p-1.5 text-green-600 hover:text-green-800 hover:bg-green-100 rounded disabled:opacity-50"
                                title="Add to expected spending"
                                aria-label={`Add ${item.category} to expected spending`}
                              >
                                {potentialActionId === `expense-accept-${item.id}` ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Check className="h-4 w-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDismissPotentialExpense(item)}
                                disabled={potentialActionId !== null}
                                className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-100 rounded disabled:opacity-50"
                                title="Dismiss without adding"
                                aria-label={`Dismiss ${item.category}`}
                              >
                                {potentialActionId === `expense-dismiss-${item.id}` ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <X className="h-4 w-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEditPotentialExpense(item)}
                                disabled={potentialActionId !== null}
                                className="p-1.5 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded disabled:opacity-50"
                                title="Edit"
                              >
                                <Edit className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePotentialExpense(item.id)}
                                disabled={potentialActionId !== null}
                                className="p-1.5 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded disabled:opacity-50"
                                title="Delete permanently"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                  {potentialExpenses.filter((item) => item.is_active).length > 0 && (
                    <div className="mt-3 pt-3 border-t border-red-200 flex justify-between text-sm font-semibold text-red-800">
                      <span>Total potential spending</span>
                      <span>{formatCurrency(totalPotentialExpenses)}</span>
                    </div>
                  )}
                </div>
              </div>

              {(potentialIncome.some((i) => i.is_active) ||
                potentialExpenses.some((e) => e.is_active)) && (
                <div className="mt-6 pt-4 border-t border-amber-200">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-lg bg-green-50 border border-green-100 p-3 text-center">
                      <div className="text-xs text-gray-600 mb-1">Potential income</div>
                      <div className="text-lg font-bold text-green-700">
                        {formatCurrency(totalPotentialIncome)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-red-50 border border-red-100 p-3 text-center">
                      <div className="text-xs text-gray-600 mb-1">Potential spending</div>
                      <div className="text-lg font-bold text-red-700">
                        {formatCurrency(totalPotentialExpenses)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-amber-50 border border-amber-100 p-3 text-center">
                      <div className="text-xs text-gray-600 mb-1">Net potential</div>
                      <div
                        className={`text-lg font-bold ${
                          totalPotentialIncome - totalPotentialExpenses >= 0
                            ? 'text-green-700'
                            : 'text-red-700'
                        }`}
                      >
                        {formatCurrency(totalPotentialIncome - totalPotentialExpenses)}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Net Income Summary */}
            {expectedIncome.filter((inc) => inc.is_active).length > 0 &&
              expectedExpenses.filter((exp) => exp.is_active).length > 0 && (
                <div className="bg-gradient-to-r from-[hsl(var(--brand-gold-50))] to-[hsl(var(--brand-gold-100))] rounded-lg border border-blue-200 p-6">
                  <h2 className="text-xl font-semibold mb-4">Budget Summary</h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-white rounded-lg p-4 border border-gray-200">
                      <div className="text-sm text-gray-600 mb-1">Total Income</div>
                      <div className="text-2xl font-bold text-green-600">
                        {formatCurrency(totalMonthlyIncome)}
                      </div>
                    </div>
                    <div className="bg-white rounded-lg p-4 border border-gray-200">
                      <div className="text-sm text-gray-600 mb-1">Total Expenses</div>
                      <div className="text-2xl font-bold text-red-600">
                        {formatCurrency(totalMonthlyExpenses)}
                      </div>
                    </div>
                    <div className="bg-white rounded-lg p-4 border border-gray-200">
                      <div className="text-sm text-gray-600 mb-1">Net Income</div>
                      <div
                        className={`text-2xl font-bold ${
                          budgetNetMonthly >= 0 ? 'text-green-600' : 'text-red-600'
                        }`}
                      >
                        {formatCurrency(budgetNetMonthly)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

            {/* Growth and Improvement Section */}
            <div className="bg-gradient-to-r from-[hsl(var(--brand-gold-50))] to-[hsl(var(--brand-gold-100))] rounded-lg border border-[hsl(var(--brand-gold-200))] p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold flex items-center">
                  <Target className="h-5 w-5 mr-2 text-purple-600" />
                  Growth and Improvement
                </h2>
              </div>

              {/* Goal Suggestions */}
              {(goalSuggestions.incomeSuggestions.length > 0 ||
                goalSuggestions.budgetReductionSuggestions.length > 0) && (
                <div className="mb-6 bg-white rounded-lg border border-purple-200 p-4">
                  <h3 className="text-lg font-medium mb-3 text-gray-900 flex items-center">
                    <Star className="h-5 w-5 mr-2 text-purple-600" />
                    Suggestions Based on Your Dashboard
                  </h3>
                  <p className="text-sm text-gray-600 mb-4">
                    Based on your dashboard goals and current budget, here are some suggested goals
                    you might want to add:
                  </p>

                  {goalSuggestions.incomeSuggestions.length > 0 && (
                    <div className="mb-4">
                      <h4 className="font-medium text-green-700 mb-2">Income Goal Suggestions:</h4>
                      <div className="space-y-2">
                        {goalSuggestions.incomeSuggestions.map((suggestion, index) => (
                          <div
                            key={index}
                            className="bg-green-50 border border-green-200 rounded-lg p-3 flex items-start justify-between"
                          >
                            <div className="flex-1">
                              <h5 className="font-medium text-green-900 mb-1">
                                {suggestion.title}
                              </h5>
                              <p className="text-sm text-gray-700">{suggestion.description}</p>
                              {suggestion.suggestedTarget && (
                                <p className="text-xs text-green-700 mt-1">
                                  Suggested target: {formatCurrency(suggestion.suggestedTarget)}
                                  /month
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-2 ml-3">
                              <button
                                onClick={() => {
                                  setIncomeGoalForm({
                                    title: suggestion.title,
                                    description: suggestion.description,
                                    goal_type: 'monthly',
                                    target_value: suggestion.suggestedTarget?.toString() || '',
                                    target_unit: 'dollars',
                                    priority_level: 3,
                                    target_date: '',
                                  })
                                  setShowIncomeGoalModal(true)
                                }}
                                className="px-3 py-1 text-xs bg-green-600 text-white rounded hover:bg-green-700"
                              >
                                Use Suggestion
                              </button>
                              <button
                                onClick={() => {
                                  setGoalSuggestions((prev) => ({
                                    ...prev,
                                    incomeSuggestions: prev.incomeSuggestions.filter(
                                      (_, i) => i !== index
                                    ),
                                  }))
                                }}
                                className="p-1 text-gray-400 hover:text-red-600 transition-colors"
                                title="Delete suggestion"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {goalSuggestions.budgetReductionSuggestions.length > 0 && (
                    <div>
                      <h4 className="font-medium text-red-700 mb-2">
                        Budget Reduction Suggestions:
                      </h4>
                      <div className="space-y-2">
                        {goalSuggestions.budgetReductionSuggestions.map((suggestion, index) => (
                          <div
                            key={index}
                            className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start justify-between"
                          >
                            <div className="flex-1">
                              <h5 className="font-medium text-red-900 mb-1">{suggestion.title}</h5>
                              <p className="text-sm text-gray-700">{suggestion.description}</p>
                              {suggestion.suggestedTarget && (
                                <p className="text-xs text-red-700 mt-1">
                                  Suggested reduction: {formatCurrency(suggestion.suggestedTarget)}
                                  /month
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-2 ml-3">
                              <button
                                onClick={() => {
                                  setBudgetReductionGoalForm({
                                    title: suggestion.title,
                                    description: suggestion.description,
                                    goal_type: 'monthly',
                                    target_value: suggestion.suggestedTarget?.toString() || '',
                                    target_unit: 'dollars',
                                    priority_level: 3,
                                    target_date: '',
                                  })
                                  setShowBudgetReductionGoalModal(true)
                                }}
                                className="px-3 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700"
                              >
                                Use Suggestion
                              </button>
                              <button
                                onClick={() => {
                                  setGoalSuggestions((prev) => ({
                                    ...prev,
                                    budgetReductionSuggestions:
                                      prev.budgetReductionSuggestions.filter((_, i) => i !== index),
                                  }))
                                }}
                                className="p-1 text-gray-400 hover:text-red-600 transition-colors"
                                title="Delete suggestion"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Manual Income Goals */}
              <div className="mb-6">
                <div className="mb-3">
                  <h3 className="text-lg font-medium text-gray-900 flex items-center">
                    <TrendingUp className="h-5 w-5 mr-2 text-green-600" />
                    Income Goals
                  </h3>
                </div>
                {incomeGoals.length > 0 ? (
                  <div className="space-y-3">
                    {incomeGoals.map((goal) => (
                      <div
                        key={goal.id}
                        className="bg-white rounded-lg border border-green-200 p-4 flex items-start justify-between hover:bg-green-50"
                      >
                        <div className="flex-1">
                          <div className="flex items-center space-x-2 mb-1">
                            <h4 className="font-semibold text-green-900">{goal.title}</h4>
                            <span className="px-2 py-1 text-xs rounded-full bg-green-100 text-green-800 capitalize">
                              {goal.goal_type}
                            </span>
                          </div>
                          {goal.description && (
                            <p className="text-sm text-gray-700 mb-2">{goal.description}</p>
                          )}
                          {goal.target_value && (
                            <div className="flex items-center space-x-4">
                              <div>
                                <span className="text-sm text-gray-600">Target:</span>
                                <span className="text-lg font-bold text-green-600 ml-2">
                                  {formatCurrency(goal.target_value)}
                                  {goal.target_unit &&
                                    goal.target_unit !== 'dollars' &&
                                    ` ${goal.target_unit}`}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-white rounded-lg border border-gray-200 p-6 text-center">
                    <TrendingUp className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h4 className="text-lg font-medium text-gray-900 mb-2">
                      No Income Goals Added
                    </h4>
                    <p className="text-sm text-gray-600 mb-4">
                      Add income goals to track your targets for side business, new business, or
                      other income sources.
                    </p>
                    <button
                      onClick={handleAddIncomeGoal}
                      className="inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-green-600 hover:bg-green-700 text-white h-9 rounded-md px-4"
                    >
                      <Plus className="h-4 w-4" />
                      Add Your First Income Goal
                    </button>
                  </div>
                )}
              </div>

              {/* Manual Budget Reduction Goals */}
              <div className="mb-6">
                <div className="mb-3">
                  <h3 className="text-lg font-medium text-gray-900 flex items-center">
                    <TrendingDown className="h-5 w-5 mr-2 text-red-600" />
                    Budget Reduction Goals
                  </h3>
                </div>
                {budgetReductionGoals.length > 0 ? (
                  <div className="space-y-3">
                    {budgetReductionGoals.map((goal) => (
                      <div
                        key={goal.id}
                        className="bg-white rounded-lg border border-red-200 p-4 flex items-start justify-between hover:bg-red-50"
                      >
                        <div className="flex-1">
                          <div className="flex items-center space-x-2 mb-1">
                            <h4 className="font-semibold text-red-900">{goal.title}</h4>
                            <span className="px-2 py-1 text-xs rounded-full bg-red-100 text-red-800 capitalize">
                              {goal.goal_type}
                            </span>
                          </div>
                          {goal.description && (
                            <p className="text-sm text-gray-700 mb-2">{goal.description}</p>
                          )}
                          {goal.target_value && (
                            <div className="flex items-center space-x-4">
                              <div>
                                <span className="text-sm text-gray-600">Target Reduction:</span>
                                <span className="text-lg font-bold text-red-600 ml-2">
                                  {formatCurrency(Math.abs(goal.target_value))}
                                  {goal.target_unit &&
                                    goal.target_unit !== 'dollars' &&
                                    ` ${goal.target_unit}`}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-white rounded-lg border border-gray-200 p-6 text-center">
                    <TrendingDown className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h4 className="text-lg font-medium text-gray-900 mb-2">
                      No Budget Reduction Goals Added
                    </h4>
                    <p className="text-sm text-gray-600 mb-4">
                      Add budget reduction goals to track your targets for cutting costs in specific
                      categories.
                    </p>
                    <button
                      onClick={handleAddBudgetReductionGoal}
                      className="inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-red-600 hover:bg-red-700 text-white h-9 rounded-md px-4"
                    >
                      <Plus className="h-4 w-4" />
                      Add Your First Reduction Goal
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Transactions Tab */}
        {activeTab === 'transactions' ? (
          <div
            className={`budget-transactions-tab ${
              showTransactionRulesModal ? 'grid grid-cols-1 lg:grid-cols-3 gap-6' : 'space-y-6'
            }`}
          >
            <div className={showTransactionRulesModal ? 'lg:col-span-2' : ''}>
              <div className="flex flex-wrap gap-2 mb-4">
                <button
                  onClick={loadTransactions}
                  disabled={isLoading}
                  className="budget-gold-btn-primary px-4 py-2 disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                  {isLoading ? 'Loading...' : 'Refresh'}
                </button>
                <button
                  type="button"
                  onClick={scanForDuplicateTransactions}
                  disabled={isLoading || transactions.length === 0}
                  className={`px-4 py-2 disabled:opacity-50 ${
                    duplicateTransactionIds.size > 0
                      ? 'budget-gold-btn-active'
                      : 'budget-gold-btn-primary'
                  }`}
                  title="Find duplicate transactions: same bank transaction number, or the same amount across different accounts within a few days (e.g. PayPal + checking transfer)"
                >
                  <Copy className="h-4 w-4" />
                  Scan for Duplicates
                  {duplicateTransactionIds.size > 0 ? ` (${duplicateTransactionIds.size})` : ''}
                </button>
                {duplicateScanMessage && (
                  <button
                    type="button"
                    onClick={clearDuplicateScan}
                    className="budget-gold-btn-outline px-3 py-2 text-sm"
                  >
                    Clear highlights
                  </button>
                )}
                <button
                  onClick={() => void saveVerifiedPeriodForDateRange()}
                  disabled={isLoading || savingVerifiedPeriod || !dateRange.start || !dateRange.end}
                  className="budget-gold-btn-primary px-4 py-2 disabled:opacity-50"
                  title="Store a compact summary of this date range for AI budget analysis. After you correct income/expense/transfer choices, save here so wider-range analysis reuses this snapshot when transactions have not changed."
                >
                  <Save className={`h-4 w-4 ${savingVerifiedPeriod ? 'opacity-70' : ''}`} />
                  {savingVerifiedPeriod ? 'Saving…' : 'Save data'}
                </button>
                {verifiedPeriods.some(
                  (p) => p.start_date === dateRange.start && p.end_date === dateRange.end
                ) && (
                  <span className="budget-gold-chip self-center text-xs rounded px-2 py-1">
                    This range is saved for analysis
                  </span>
                )}
                {connections.length > 0 && (
                  <button
                    onClick={syncAllConnections}
                    disabled={isLoading}
                    className="budget-gold-btn-primary px-4 py-2 disabled:opacity-50"
                    title="Sync transactions from all bank connections for the selected date range"
                  >
                    <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                    {isLoading ? 'Syncing...' : 'Sync All'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    if (showTransactionRulesModal) {
                      setShowTransactionRulesModal(false)
                      setEditingRuleId(null)
                      setTransactionRuleForm({
                        keyword: '',
                        transaction_type: 'expense',
                        category_type: 'personal',
                      })
                    } else {
                      setShowTransactionRulesModal(true)
                      await loadTransactionRules()
                    }
                  }}
                  className={`px-4 py-2 disabled:opacity-50 ${
                    showTransactionRulesModal ? 'budget-gold-btn-active' : 'budget-gold-btn-primary'
                  }`}
                  title="Manage transaction categorization rules and colors"
                >
                  <Settings className="h-4 w-4" />
                  Rules
                </button>
              </div>

              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                  <h2
                    id="budget-transactions-heading"
                    tabIndex={-1}
                    className="text-xl font-semibold flex items-center"
                  >
                    <CreditCard className="h-5 w-5 mr-2" />
                    Transactions
                  </h2>
                  <div className="flex items-center space-x-2">
                    <label className="text-sm font-medium">From:</label>
                    <input
                      type="date"
                      value={dateRange.start}
                      onChange={(e) => {
                        setCashFlowReview(null)
                        setDateRange((prev) => ({ ...prev, start: e.target.value }))
                      }}
                      className="px-3 py-1 border border-gray-300 rounded text-sm"
                    />
                  </div>
                  <div className="flex items-center space-x-2">
                    <label className="text-sm font-medium">To:</label>
                    <input
                      type="date"
                      value={dateRange.end}
                      onChange={(e) => {
                        setCashFlowReview(null)
                        setDateRange((prev) => ({ ...prev, end: e.target.value }))
                      }}
                      className="px-3 py-1 border border-gray-300 rounded text-sm"
                    />
                  </div>
                </div>

                {cashFlowReview && (
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 p-3 text-sm text-gray-700 dark:border-blue-900/60 dark:text-gray-200">
                    <p>
                      <strong>Cash-flow review:</strong>{' '}
                      {cashFlowReview.filter && `${cashFlowReview.filter.label} · `}
                      {formatCashFlowRange(cashFlowReview.range)}
                    </p>
                    {cashFlowReview.filter && (
                      <button
                        type="button"
                        className="font-medium underline underline-offset-2"
                        onClick={() => setCashFlowReview({ range: cashFlowReview.range })}
                      >
                        Show all transactions for this week
                      </button>
                    )}
                  </div>
                )}

                {!cashFlowReview?.filter && flaggedTransactions.length > 0 && (
                  <div className="budget-flagged-panel mb-6 rounded-lg border p-0">
                    <button
                      onClick={() => setShowFlaggedSection(!showFlaggedSection)}
                      className="budget-flagged-panel-header w-full flex items-center justify-between p-4 text-left transition-colors rounded-lg"
                    >
                      <div className="flex items-center gap-2">
                        <Flag className="h-5 w-5 text-red-500 dark:text-red-400 fill-red-500/20" />
                        <h3 className="font-semibold budget-flagged-panel-title">
                          Flagged for Review ({flaggedTransactions.length})
                        </h3>
                      </div>
                      {showFlaggedSection ? (
                        <ChevronUp className="h-4 w-4 budget-flagged-panel-muted" />
                      ) : (
                        <ChevronDown className="h-4 w-4 budget-flagged-panel-muted" />
                      )}
                    </button>
                    {showFlaggedSection && (
                      <div className="px-4 pb-4 space-y-2">
                        <p className="text-sm budget-flagged-panel-body mb-3">
                          Review these transactions to verify fraud or clarify charges. Check the
                          box when managed.
                        </p>
                        {flaggedTransactions.map((tx) => (
                          <div
                            key={tx.id}
                            className="budget-flagged-item flex items-center gap-3 p-3 rounded-lg border"
                          >
                            <label className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
                              <input
                                type="checkbox"
                                onChange={() => resolveFlaggedTransaction(tx.id)}
                                className="w-4 h-4 rounded border-gray-300 text-green-600 focus:ring-green-500 dark:border-[hsl(43_76%_52%/0.55)] dark:bg-black"
                                aria-label="Mark as managed"
                              />
                              <div className="min-w-0 flex-1">
                                <h4 className="font-medium truncate budget-flagged-panel-title">
                                  {tx.name}
                                </h4>
                                <p className="text-sm budget-flagged-panel-body">
                                  {tx.bank_accounts?.name} •{' '}
                                  {new Date(tx.date).toLocaleDateString()} •{' '}
                                  {formatCurrency(tx.amount)}
                                </p>
                              </div>
                            </label>
                            <span className="text-xs font-medium flex-shrink-0 budget-flagged-panel-accent">
                              Flagged
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {cashFlowReview && isLoading ? (
                  <p role="status" className="py-6 text-sm text-gray-600 dark:text-gray-300">
                    Loading transactions for this week…
                  </p>
                ) : cashFlowReview && cashFlowLedgerError ? (
                  <p role="status" className="py-6 text-sm text-gray-700 dark:text-gray-200">
                    Couldn’t load the ledger for this week. Try Refresh.
                  </p>
                ) : cashFlowReview?.filter && displayedTransactions.length === 0 ? (
                  <p className="py-6 text-sm text-gray-700 dark:text-gray-200">
                    These transactions are no longer in the visible ledger for this week. Return to
                    Overview to update the comparison.
                  </p>
                ) : transactions.length === 0 ? (
                  <div className="text-center py-8">
                    <CreditCard className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">
                      No Transactions Found
                    </h3>
                    <p className="text-gray-600 mb-4">
                      {connections.length === 0
                        ? 'Connect a bank account first to see your transactions.'
                        : 'No transactions in this date range. Try syncing from your bank or adjusting the date range.'}
                    </p>
                    {connections.length > 0 && (
                      <button
                        onClick={syncAllConnections}
                        disabled={isLoading}
                        className="budget-gold-btn-primary px-4 py-2 disabled:opacity-50"
                      >
                        {isLoading ? 'Syncing...' : 'Sync All'}
                      </button>
                    )}
                  </div>
                ) : (
                  <div>
                    {cashFlowReview?.filter && (
                      <p className="mb-2 text-xs text-gray-600 dark:text-gray-300">
                        Totals are for the full week. The list below shows the transactions behind
                        this change.
                      </p>
                    )}
                    <div
                      className={`mb-4 grid grid-cols-1 sm:grid-cols-3 gap-3 ${isLoading ? 'opacity-70' : ''}`}
                    >
                      {isLoading && (
                        <p className="sm:col-span-3 text-xs text-gray-500 dark:text-gray-400 -mb-1">
                          Recalculating totals for selected period…
                        </p>
                      )}
                      <div className="rounded-lg border border-green-200 bg-green-50/80 p-4 dark:border-green-900/40 dark:bg-green-950/20">
                        <p className="text-xs font-medium uppercase tracking-wide text-green-700 dark:text-green-300">
                          Income
                        </p>
                        <p className="mt-1 text-2xl font-semibold text-green-700 dark:text-green-300">
                          {formatCurrency(transactionPeriodSummary.incomeTotal)}
                        </p>
                        <p className="mt-1 text-xs text-green-700/80 dark:text-green-300/80">
                          {transactionPeriodSummary.incomeCount.toLocaleString()} transaction
                          {transactionPeriodSummary.incomeCount !== 1 ? 's' : ''}
                        </p>
                      </div>
                      <div className="rounded-lg border border-red-200 bg-red-50/80 p-4 dark:border-red-900/40 dark:bg-red-950/20">
                        <p className="text-xs font-medium uppercase tracking-wide text-red-700 dark:text-red-300">
                          Expenses
                        </p>
                        <p className="mt-1 text-2xl font-semibold text-red-700 dark:text-red-300">
                          {formatCurrency(transactionPeriodSummary.expenseTotal)}
                        </p>
                        <p className="mt-1 text-xs text-red-700/80 dark:text-red-300/80">
                          {transactionPeriodSummary.expenseCount.toLocaleString()} transaction
                          {transactionPeriodSummary.expenseCount !== 1 ? 's' : ''}
                        </p>
                      </div>
                      <div
                        className={`rounded-lg border p-4 ${
                          transactionPeriodSummary.netProfit >= 0
                            ? 'border-emerald-200 bg-emerald-50/80 dark:border-emerald-900/40 dark:bg-emerald-950/20'
                            : 'border-amber-200 bg-amber-50/80 dark:border-amber-900/40 dark:bg-amber-950/20'
                        }`}
                      >
                        <p
                          className={`text-xs font-medium uppercase tracking-wide ${
                            transactionPeriodSummary.netProfit >= 0
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          Net (profitability)
                        </p>
                        <p
                          className={`mt-1 text-2xl font-semibold ${
                            transactionPeriodSummary.netProfit >= 0
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {formatCurrency(transactionPeriodSummary.netProfit)}
                        </p>
                        <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">
                          {cashFlowReview
                            ? formatCashFlowRange(cashFlowReview.range)
                            : dateRange.start && dateRange.end
                              ? `${new Date(dateRange.start).toLocaleDateString()} – ${new Date(
                                  dateRange.end
                                ).toLocaleDateString()}`
                              : 'Selected period'}
                          {transactionPeriodSummary.transferCount > 0 && (
                            <span>
                              {' '}
                              · {transactionPeriodSummary.transferCount.toLocaleString()} transfer
                              {transactionPeriodSummary.transferCount !== 1 ? 's' : ''} excluded
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                      <span className="text-sm text-gray-600">
                        Showing {displayedTransactions.length.toLocaleString()} transaction
                        {displayedTransactions.length !== 1 ? 's' : ''}
                        {!cashFlowReview?.filter &&
                          transactionsPagination.total != null &&
                          transactions.length < transactionsPagination.total && (
                            <span className="text-amber-700">
                              {' '}
                              of {transactionsPagination.total.toLocaleString()}
                            </span>
                          )}
                        {!cashFlowReview && dateRange.start && dateRange.end && (
                          <span>
                            {' '}
                            from {new Date(dateRange.start).toLocaleDateString()} to{' '}
                            {new Date(dateRange.end).toLocaleDateString()}
                          </span>
                        )}
                      </span>
                      {duplicateScanMessage && (
                        <span className="text-sm budget-gold-chip rounded px-2 py-1">
                          {duplicateScanMessage}
                        </span>
                      )}
                      {transactionsPagination.hasMore && (
                        <button
                          onClick={loadMoreTransactions}
                          disabled={isLoading}
                          className="budget-gold-btn-outline px-4 py-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {isLoading ? (
                            <>
                              <RefreshCw className="h-4 w-4 animate-spin" />
                              Loading...
                            </>
                          ) : (
                            <>
                              Load more transactions
                              <ChevronDown className="h-4 w-4" />
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    <div
                      className="overflow-y-auto pr-2 space-y-2"
                      style={{
                        height: '70vh',
                        minHeight: '300px',
                        overscrollBehavior: 'contain',
                        WebkitOverflowScrolling: 'touch',
                      }}
                    >
                      {displayedTransactions.map((transaction) => {
                        if (!transaction?.id) return null

                        const classified = classifyTransactionForLedger(
                          transaction,
                          transactionRules
                        )
                        const isIncome = classified.isIncome
                        const isExpense = classified.isExpense
                        const isMoneyTransfer = classified.isMoneyTransfer

                        const isSelected = selectedTransactionId === transaction.id
                        const isDuplicate =
                          duplicateTransactionIds.size > 0 &&
                          duplicateTransactionIds.has(transaction.id)

                        return (
                          <div
                            key={transaction.id}
                            onClick={() =>
                              setSelectedTransactionId((prev) =>
                                prev === transaction.id ? null : transaction.id
                              )
                            }
                            className={`flex items-center justify-between p-3 border rounded-lg cursor-pointer transition-colors ${
                              isDuplicate
                                ? 'budget-duplicate-txn'
                                : isSelected
                                  ? 'budget-gold-selected'
                                  : 'border-gray-200 hover:border-gray-300'
                            }`}
                          >
                            <div className="flex items-center space-x-3 flex-1 min-w-0">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  if (!transaction.is_flagged) flagTransaction(transaction.id)
                                }}
                                className="flex-shrink-0 p-1 rounded hover:bg-gray-100 transition-colors"
                                title={
                                  transaction.is_flagged ? 'Flagged for review' : 'Flag for review'
                                }
                              >
                                <Flag
                                  className={`h-4 w-4 ${
                                    transaction.is_flagged
                                      ? 'text-red-600 fill-red-100'
                                      : 'text-gray-400'
                                  }`}
                                />
                              </button>
                              <div
                                className={`p-2 rounded-full flex-shrink-0 ${
                                  isMoneyTransfer
                                    ? 'bg-gray-100 text-gray-600'
                                    : isExpense
                                      ? 'bg-red-100 text-red-600'
                                      : 'bg-green-100 text-green-600'
                                }`}
                              >
                                {isMoneyTransfer ? (
                                  <Minus className="h-4 w-4" />
                                ) : isExpense ? (
                                  <TrendingDown className="h-4 w-4" />
                                ) : (
                                  <TrendingUp className="h-4 w-4" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <h4 className="font-medium truncate">{transaction.name}</h4>
                                <p className="text-sm text-gray-600">
                                  {transaction.bank_accounts?.name} •{' '}
                                  {cashFlowReview
                                    ? formatCashFlowRange({
                                        start: transaction.date,
                                        end: transaction.date,
                                      })
                                    : new Date(transaction.date).toLocaleDateString()}
                                  {transaction.pending && (
                                    <span className="text-yellow-600 ml-2">• Pending</span>
                                  )}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              {cashFlowReview?.filter && !isSelected && (
                                <button
                                  type="button"
                                  className="budget-gold-btn-outline px-2 py-1 text-xs"
                                  aria-label={`Correct transaction: ${transaction.name}`}
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    setSelectedTransactionId(transaction.id)
                                  }}
                                >
                                  Correct
                                </button>
                              )}
                              {isSelected && (
                                <div
                                  className="flex flex-col items-end gap-2"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="flex items-center gap-1">
                                    <button
                                      onClick={() =>
                                        setTransactionTypeOverride(transaction.id, 'income')
                                      }
                                      className={`p-2 budget-gold-icon-btn ${
                                        isIncome && !isMoneyTransfer
                                          ? 'budget-gold-icon-btn--on'
                                          : ''
                                      }`}
                                      title="Mark as income"
                                    >
                                      <TrendingUp className="h-4 w-4" />
                                    </button>
                                    <button
                                      onClick={() =>
                                        setTransactionTypeOverride(transaction.id, 'transfer')
                                      }
                                      className={`p-2 budget-gold-icon-btn ${
                                        isMoneyTransfer ? 'budget-gold-icon-btn--on' : ''
                                      }`}
                                      title="Mark as transfer"
                                    >
                                      <Minus className="h-4 w-4" />
                                    </button>
                                    <button
                                      onClick={() =>
                                        setTransactionTypeOverride(transaction.id, 'expense')
                                      }
                                      className={`p-2 budget-gold-icon-btn ${
                                        isExpense ? 'budget-gold-icon-btn--on' : ''
                                      }`}
                                      title="Mark as expense"
                                    >
                                      <TrendingDown className="h-4 w-4" />
                                    </button>
                                    <button
                                      onClick={() => excludeTransaction(transaction.id)}
                                      className="p-2 budget-gold-icon-btn"
                                      title="Remove duplicate"
                                    >
                                      <X className="h-4 w-4" />
                                    </button>
                                    <button
                                      onClick={() =>
                                        !transaction.is_flagged && flagTransaction(transaction.id)
                                      }
                                      className={`p-2 budget-gold-icon-btn ${
                                        transaction.is_flagged
                                          ? 'budget-gold-icon-btn--on cursor-default'
                                          : ''
                                      }`}
                                      title={
                                        transaction.is_flagged
                                          ? 'Flagged for review'
                                          : 'Flag for review'
                                      }
                                      disabled={transaction.is_flagged}
                                    >
                                      <Flag
                                        className={`h-4 w-4 ${transaction.is_flagged ? 'fill-red-200' : ''}`}
                                      />
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1">
                                    <DollarSign className="h-4 w-4 text-gray-500 flex-shrink-0" />
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0.01"
                                      value={amountEditInput}
                                      onChange={(e) => setAmountEditInput(e.target.value)}
                                      className="w-24 text-sm border-0 p-0 focus:ring-0 focus:outline-none text-right"
                                      title="Edit amount (always positive — use arrows for income vs expense)"
                                      aria-label="Transaction amount"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => saveSelectedTransactionAmount(transaction.id)}
                                      className="p-1.5 budget-gold-icon-btn budget-gold-icon-btn--on"
                                      title="Save amount"
                                    >
                                      <Save className="h-3.5 w-3.5" />
                                    </button>
                                    {transaction.amount_override != null && (
                                      <button
                                        type="button"
                                        onClick={() => resetSelectedTransactionAmount(transaction)}
                                        className="p-1.5 budget-gold-icon-btn text-xs"
                                        title="Reset to bank amount"
                                      >
                                        Reset
                                      </button>
                                    )}
                                  </div>
                                  {transaction.source_amount != null &&
                                    transaction.amount_override != null && (
                                      <p className="text-[11px] text-gray-500">
                                        Bank raw: {formatCurrency(transaction.source_amount)}
                                      </p>
                                    )}
                                </div>
                              )}
                              <div className="text-right">
                                <div
                                  className={`font-semibold ${
                                    isMoneyTransfer
                                      ? 'text-gray-600'
                                      : isExpense
                                        ? 'text-red-600'
                                        : 'text-green-600'
                                  }`}
                                >
                                  {formatCurrency(transaction.amount)}
                                </div>
                                {transaction.amount_override != null && (
                                  <div className="text-[11px] text-[hsl(43_55%_32%)]">
                                    Edited amount
                                  </div>
                                )}
                                {transaction.transaction_categorizations?.[0]
                                  ?.budget_categories && (
                                  <div className="text-xs text-gray-500">
                                    {
                                      transaction.transaction_categorizations[0].budget_categories
                                        .name
                                    }
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    {transactionsPagination.hasMore && (
                      <div className="mt-4 flex justify-center">
                        <button
                          onClick={loadMoreTransactions}
                          disabled={isLoading}
                          className="budget-gold-btn-outline px-6 py-3 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {isLoading ? (
                            <>
                              <RefreshCw className="h-4 w-4 animate-spin" />
                              Loading more...
                            </>
                          ) : (
                            <>
                              Load more transactions
                              <ChevronDown className="h-4 w-4" />
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {showTransactionRulesModal && (
              <aside className="lg:col-span-1">
                <div className="bg-white rounded-lg border border-gray-200 p-4 lg:sticky lg:top-4 space-y-4 max-h-[calc(100vh-8rem)] lg:max-h-[calc(100vh-6rem)] flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                        <Settings className="h-5 w-5 text-[hsl(43_76%_42%)]" />
                        Transaction rules
                      </h3>
                      <p className="text-xs text-gray-600 mt-1">
                        If a transaction name contains your keyword, it uses the type and category
                        you set below.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowTransactionRulesModal(false)
                        setEditingRuleId(null)
                        setTransactionRuleForm({
                          keyword: '',
                          transaction_type: 'expense',
                          category_type: 'personal',
                        })
                      }}
                      className="p-1 budget-gold-icon-btn"
                      title="Close"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="space-y-3 border-t border-gray-100 pt-4">
                    <label className="block text-xs font-medium text-gray-700">Keyword</label>
                    <input
                      type="text"
                      value={transactionRuleForm.keyword}
                      onChange={(e) =>
                        setTransactionRuleForm((prev) => ({ ...prev, keyword: e.target.value }))
                      }
                      placeholder="e.g. uber, payroll"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Type</label>
                        <select
                          value={transactionRuleForm.transaction_type}
                          onChange={(e) =>
                            setTransactionRuleForm((prev) => ({
                              ...prev,
                              transaction_type: e.target.value as 'income' | 'expense' | 'transfer',
                            }))
                          }
                          className="w-full px-2 py-2 border border-gray-300 rounded-lg text-sm"
                        >
                          <option value="expense">Expense</option>
                          <option value="income">Income</option>
                          <option value="transfer">Transfer</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          Category
                        </label>
                        <select
                          value={transactionRuleForm.category_type}
                          onChange={(e) =>
                            setTransactionRuleForm((prev) => ({
                              ...prev,
                              category_type: e.target.value as 'personal' | 'business',
                            }))
                          }
                          className="w-full px-2 py-2 border border-gray-300 rounded-lg text-sm"
                        >
                          <option value="personal">Personal</option>
                          <option value="business">Business</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void saveTransactionRule()}
                        disabled={isSavingRule || !transactionRuleForm.keyword.trim()}
                        className="budget-gold-btn-primary flex-1 min-w-[8rem] px-3 py-2 disabled:opacity-50 text-sm"
                      >
                        {isSavingRule ? 'Saving…' : editingRuleId ? 'Update rule' : 'Add rule'}
                      </button>
                      {editingRuleId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRuleId(null)
                            setTransactionRuleForm({
                              keyword: '',
                              transaction_type: 'expense',
                              category_type: 'personal',
                            })
                          }}
                          className="budget-gold-btn-outline px-3 py-2 text-sm"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-gray-100 pt-3 flex-1 min-h-0 flex flex-col">
                    <h4 className="text-sm font-medium text-gray-800 mb-2">Your rules</h4>
                    {isLoadingRules ? (
                      <div className="flex items-center gap-2 text-sm text-gray-500 py-4">
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        Loading rules…
                      </div>
                    ) : transactionRules.length === 0 ? (
                      <p className="text-sm text-gray-500 py-2">No rules yet. Add one above.</p>
                    ) : (
                      <ul className="space-y-2 overflow-y-auto pr-1 flex-1">
                        {transactionRules.map((rule) => (
                          <li
                            key={rule.id}
                            className="flex items-start justify-between gap-2 rounded-lg border border-gray-100 bg-gray-50/80 p-2 text-sm"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-gray-900 truncate">
                                {rule.keyword}
                              </div>
                              <div className="text-xs text-gray-600 capitalize">
                                {rule.transaction_type} · {rule.category_type}
                                {!rule.is_active && (
                                  <span className="text-amber-700"> · inactive</span>
                                )}
                              </div>
                            </div>
                            <div className="flex shrink-0 gap-1">
                              <button
                                type="button"
                                onClick={() => editTransactionRule(rule)}
                                className="p-1.5 budget-gold-icon-btn"
                                title="Edit"
                              >
                                <Edit className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void deleteTransactionRule(rule.id)}
                                className="p-1.5 budget-gold-icon-btn"
                                title="Delete"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </aside>
            )}
          </div>
        ) : null}

        {/* Analysis Tab */}
        {activeTab === 'tax-advisor' && <TaxAdvisorTab />}

        {activeTab === 'analysis' && (
          <div className="budget-analysis-tab space-y-6">
            <div className="budget-analysis-section">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="text-xl font-semibold flex items-center budget-analysis-section-title">
                  <Brain className="h-5 w-5 mr-2" />
                  AI Budget Analysis
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void loadSavedAnalyses()
                      setShowLoadAnalysisModal(true)
                    }}
                    className="budget-analysis-outline-btn inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
                  >
                    <Eye className="h-4 w-4" />
                    Saved Analyses
                    {savedAnalyses.length > 0 ? ` (${savedAnalyses.length})` : ''}
                  </button>
                  {analysis && (
                    <button
                      type="button"
                      onClick={openSaveAnalysisModal}
                      disabled={savingAnalysis}
                      className="budget-analysis-btn-success inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors disabled:opacity-60"
                    >
                      {savingAnalysis ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      Save Analysis
                    </button>
                  )}
                </div>
              </div>

              {/* Date Range Selection */}
              <div className="mb-6 budget-analysis-meta">
                <h3 className="text-sm font-medium budget-analysis-body mb-3">
                  Select Date Range for Analysis
                </h3>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center space-x-2">
                    <label className="text-sm font-medium budget-analysis-body">From:</label>
                    <input
                      type="date"
                      value={analysisDateRange.start}
                      onChange={(e) =>
                        setAnalysisDateRange((prev) => ({ ...prev, start: e.target.value }))
                      }
                      className="px-3 py-2 border border-[hsl(43_76%_52%/0.35)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(43_76%_52%)]"
                    />
                  </div>
                  <div className="flex items-center space-x-2">
                    <label className="text-sm font-medium budget-analysis-body">To:</label>
                    <input
                      type="date"
                      value={analysisDateRange.end}
                      onChange={(e) =>
                        setAnalysisDateRange((prev) => ({ ...prev, end: e.target.value }))
                      }
                      className="px-3 py-2 border border-[hsl(43_76%_52%/0.35)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(43_76%_52%)]"
                    />
                  </div>
                  <button
                    onClick={analyzeBudget}
                    disabled={isLoading}
                    className="budget-analysis-btn-primary flex items-center space-x-2 px-4 py-2 rounded-lg disabled:opacity-50"
                  >
                    <Brain className="h-4 w-4" />
                    <span>{isLoading ? 'Analyzing...' : 'Run Analysis'}</span>
                  </button>
                </div>
              </div>

              {!analysis ? (
                <div className="text-center py-8">
                  <Brain className="h-12 w-12 budget-analysis-muted mx-auto mb-4" />
                  <h3 className="text-lg font-medium budget-analysis-section-title mb-2">
                    No Analysis Available
                  </h3>
                  <p className="budget-analysis-muted mb-4">
                    Run Analysis reads your classified transactions like a CPA, financial advisor,
                    and business advisor — savings, cash flow, and ways to raise profitability.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  <AnalysisHealthSection
                    analysis={analysis as NormalizedBudgetAnalysis}
                    spendingSummary={analysisSpendingSummary}
                    periodChange={periodNetWorth}
                    netWorthLoading={netWorthLoading}
                  />

                  {analysisRunSummary && (
                    <div className="budget-analysis-meta">
                      <h3 className="font-semibold budget-analysis-section-title mb-2">
                        This analysis used
                      </h3>
                      <ul className="space-y-2 budget-analysis-body">
                        <li>
                          <span className="font-medium budget-analysis-body">
                            Date range you selected:{' '}
                          </span>
                          {analysisRunSummary.analysis_scope.requested_start_date} →{' '}
                          {analysisRunSummary.analysis_scope.requested_end_date}
                        </li>
                        <li>
                          <span className="font-medium budget-analysis-body">
                            Bank transactions in that range:{' '}
                          </span>
                          {analysisRunSummary.analysis_scope.transactions_analyzed_count}
                          {analysisRunSummary.analysis_scope.earliest_transaction_date &&
                            analysisRunSummary.analysis_scope.latest_transaction_date && (
                              <span className="budget-analysis-muted">
                                {' '}
                                (earliest line{' '}
                                {analysisRunSummary.analysis_scope.earliest_transaction_date},
                                latest {analysisRunSummary.analysis_scope.latest_transaction_date})
                              </span>
                            )}
                        </li>
                        {analysisRunSummary.verified_periods_applied.length > 0 && (
                          <li>
                            <span className="font-medium budget-analysis-body">
                              User-saved verified periods (compact AI context):{' '}
                            </span>
                            {analysisRunSummary.verified_periods_applied
                              .map(
                                (p) => `${p.start_date}–${p.end_date} (${p.transaction_count} tx)`
                              )
                              .join('; ')}
                            {analysisRunSummary.ai_prompt_transactions_omitted_count > 0 && (
                              <span className="budget-analysis-muted">
                                {' '}
                                — {analysisRunSummary.ai_prompt_transactions_omitted_count} lines
                                omitted from the long transaction sample in the AI prompt.
                              </span>
                            )}
                          </li>
                        )}
                        <li>
                          <span className="font-medium budget-analysis-body">
                            AI tokens (this run):{' '}
                          </span>
                          {analysisRunSummary.ai_usage.total_tokens != null ? (
                            <>
                              {analysisRunSummary.ai_usage.total_tokens.toLocaleString()} total
                              {analysisRunSummary.ai_usage.input_tokens != null &&
                                analysisRunSummary.ai_usage.output_tokens != null && (
                                  <span className="budget-analysis-muted">
                                    {' '}
                                    ({analysisRunSummary.ai_usage.input_tokens.toLocaleString()}{' '}
                                    prompt +{' '}
                                    {analysisRunSummary.ai_usage.output_tokens.toLocaleString()}{' '}
                                    completion)
                                  </span>
                                )}
                              {analysisRunSummary.ai_usage.cached_input_tokens != null &&
                                analysisRunSummary.ai_usage.cached_input_tokens > 0 && (
                                  <span className="budget-analysis-muted">
                                    {' '}
                                    · cached prompt tokens:{' '}
                                    {analysisRunSummary.ai_usage.cached_input_tokens.toLocaleString()}
                                  </span>
                                )}
                            </>
                          ) : (
                            <span className="budget-analysis-muted">
                              not reported by the provider for this call
                            </span>
                          )}
                          <span className="budget-analysis-muted">
                            {' '}
                            · model {analysisRunSummary.ai_usage.model}
                          </span>
                        </li>
                      </ul>
                    </div>
                  )}

                  {analysis.cash_flow_brief &&
                    (analysis.cash_flow_brief.period_verdict ||
                      analysis.cash_flow_brief.net_profit_commentary) && (
                      <div className="budget-analysis-section">
                        <h3 className="text-lg font-semibold mb-4 flex items-center budget-analysis-section-title">
                          <DollarSign className="h-5 w-5 mr-2" />
                          Cash Flow & Profitability
                        </h3>
                        {analysis.cash_flow_brief.period_verdict && (
                          <p className="text-sm font-medium budget-analysis-body mb-3">
                            {analysis.cash_flow_brief.period_verdict}
                          </p>
                        )}
                        {analysis.cash_flow_brief.net_profit_commentary && (
                          <p className="text-sm budget-analysis-body mb-2">
                            {analysis.cash_flow_brief.net_profit_commentary}
                          </p>
                        )}
                        {analysis.cash_flow_brief.margin_commentary && (
                          <p className="text-sm budget-analysis-body mb-3">
                            {analysis.cash_flow_brief.margin_commentary}
                          </p>
                        )}
                        {analysis.cash_flow_brief.liquidity_notes &&
                          analysis.cash_flow_brief.liquidity_notes.length > 0 && (
                            <ul className="space-y-1">
                              {analysis.cash_flow_brief.liquidity_notes.map((note, i) => (
                                <li
                                  key={i}
                                  className="text-sm budget-analysis-body flex items-start"
                                >
                                  <span className="budget-analysis-highlight mr-2">•</span>
                                  {note}
                                </li>
                              ))}
                            </ul>
                          )}
                      </div>
                    )}

                  {analysis.cpa_insights &&
                    ((analysis.cpa_insights.bookkeeping_notes?.length ?? 0) > 0 ||
                      (analysis.cpa_insights.tax_planning_notes?.length ?? 0) > 0 ||
                      (analysis.cpa_insights.risk_flags?.length ?? 0) > 0) && (
                      <div className="budget-analysis-section">
                        <h3 className="text-lg font-semibold mb-4 flex items-center budget-analysis-section-title">
                          <Building2 className="h-5 w-5 mr-2" />
                          CPA Observations
                        </h3>
                        <p className="text-xs budget-analysis-muted mb-3">
                          Planning notes from the ledger — not formal tax, legal, or investment
                          advice.
                        </p>
                        {analysis.cpa_insights.bookkeeping_notes &&
                          analysis.cpa_insights.bookkeeping_notes.length > 0 && (
                            <div className="budget-analysis-subcard p-4 mb-3">
                              <h4 className="font-medium mb-2 budget-analysis-section-title">
                                Books & classification
                              </h4>
                              <ul className="space-y-1">
                                {analysis.cpa_insights.bookkeeping_notes.map((note, i) => (
                                  <li
                                    key={i}
                                    className="text-sm budget-analysis-body flex items-start"
                                  >
                                    <span className="budget-analysis-highlight mr-2">•</span>
                                    {note}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        {analysis.cpa_insights.tax_planning_notes &&
                          analysis.cpa_insights.tax_planning_notes.length > 0 && (
                            <div className="budget-analysis-subcard p-4 mb-3">
                              <h4 className="font-medium mb-2 budget-analysis-section-title">
                                Tax-planning observations
                              </h4>
                              <ul className="space-y-1">
                                {analysis.cpa_insights.tax_planning_notes.map((note, i) => (
                                  <li
                                    key={i}
                                    className="text-sm budget-analysis-body flex items-start"
                                  >
                                    <span className="budget-analysis-highlight mr-2">•</span>
                                    {note}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        {analysis.cpa_insights.risk_flags &&
                          analysis.cpa_insights.risk_flags.length > 0 && (
                            <div className="budget-analysis-subcard p-4">
                              <h4 className="font-medium mb-2 budget-analysis-warning">
                                Risk flags
                              </h4>
                              <ul className="space-y-1">
                                {analysis.cpa_insights.risk_flags.map((note, i) => (
                                  <li
                                    key={i}
                                    className="text-sm budget-analysis-body flex items-start"
                                  >
                                    <span className="budget-analysis-warning mr-2">•</span>
                                    {note}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                      </div>
                    )}

                  {analysis.profitability_opportunities &&
                    analysis.profitability_opportunities.length > 0 && (
                      <div className="budget-analysis-section">
                        <h3 className="text-lg font-semibold mb-4 flex items-center budget-analysis-section-title">
                          <TrendingUp className="h-5 w-5 mr-2" />
                          Profitability Opportunities
                        </h3>
                        <div className="space-y-3">
                          {analysis.profitability_opportunities.map((opportunity, i) => (
                            <div key={i} className="budget-analysis-subcard p-4">
                              <div className="flex items-start justify-between gap-3 mb-2">
                                <h4 className="font-medium budget-analysis-body">
                                  {opportunity.title}
                                </h4>
                                <span className="text-sm font-semibold budget-analysis-positive whitespace-nowrap">
                                  {opportunity.estimated_monthly_impact >= 0 ? '+' : ''}
                                  {formatCurrency(opportunity.estimated_monthly_impact)}
                                  /mo
                                </span>
                              </div>
                              <p className="text-xs uppercase tracking-wide budget-analysis-muted mb-2">
                                {opportunity.type.replace(/_/g, ' ')} · {opportunity.confidence}{' '}
                                confidence
                              </p>
                              {opportunity.evidence && (
                                <p className="text-sm budget-analysis-muted mb-2">
                                  Evidence: {opportunity.evidence}
                                </p>
                              )}
                              <p className="text-sm budget-analysis-body">
                                {opportunity.recommendation}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  {analysis.growth_strategy &&
                    (analysis.growth_strategy.summary ||
                      (analysis.growth_strategy.income_plays?.length ?? 0) > 0) && (
                      <div className="budget-analysis-section">
                        <h3 className="text-lg font-semibold mb-4 flex items-center budget-analysis-section-title">
                          <Zap className="h-5 w-5 mr-2" />
                          Growth Strategy
                        </h3>
                        {analysis.growth_strategy.summary && (
                          <p className="text-sm budget-analysis-body mb-4">
                            {analysis.growth_strategy.summary}
                          </p>
                        )}
                        {analysis.growth_strategy.income_plays &&
                          analysis.growth_strategy.income_plays.length > 0 && (
                            <div className="budget-analysis-subcard p-4 mb-3">
                              <h4 className="font-medium mb-2 budget-analysis-positive">
                                Income plays
                              </h4>
                              <ul className="space-y-1">
                                {analysis.growth_strategy.income_plays.map((play, i) => (
                                  <li
                                    key={i}
                                    className="text-sm budget-analysis-body flex items-start"
                                  >
                                    <span className="budget-analysis-positive mr-2">•</span>
                                    {play}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        {analysis.growth_strategy.investment_vs_waste &&
                          analysis.growth_strategy.investment_vs_waste.length > 0 && (
                            <div className="budget-analysis-subcard p-4 mb-3">
                              <h4 className="font-medium mb-2 budget-analysis-section-title">
                                Invest vs cut
                              </h4>
                              <ul className="space-y-1">
                                {analysis.growth_strategy.investment_vs_waste.map((item, i) => (
                                  <li
                                    key={i}
                                    className="text-sm budget-analysis-body flex items-start"
                                  >
                                    <span className="budget-analysis-highlight mr-2">•</span>
                                    {item}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        {analysis.growth_strategy.next_90_days &&
                          analysis.growth_strategy.next_90_days.length > 0 && (
                            <div className="budget-analysis-subcard p-4">
                              <h4 className="font-medium mb-2 budget-analysis-section-title">
                                Next 90 days
                              </h4>
                              <ul className="space-y-1">
                                {analysis.growth_strategy.next_90_days.map((item, i) => (
                                  <li
                                    key={i}
                                    className="text-sm budget-analysis-body flex items-start"
                                  >
                                    <span className="budget-analysis-highlight mr-2">•</span>
                                    {item}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                      </div>
                    )}

                  {/* Accountability Questions */}
                  {analysis.accountability_questions &&
                    analysis.accountability_questions.length > 0 && (
                      <div className="budget-analysis-section">
                        <h3 className="text-lg font-semibold mb-4 flex items-center budget-analysis-warning">
                          <AlertTriangle className="h-5 w-5 mr-2" />
                          Accountability Questions
                        </h3>
                        <div className="space-y-3">
                          {analysis.accountability_questions.map((item, index) => (
                            <AccountabilityQuestionCard
                              key={index}
                              question={item}
                              index={index}
                              onExpectedExpenseUpdated={loadExpectedExpenses}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                  {/* Side Business Analysis */}
                  {analysis.side_business_analysis && (
                    <div className="budget-analysis-section">
                      <h3 className="text-lg font-semibold mb-4 flex items-center budget-analysis-section-title">
                        <TrendingUp className="h-5 w-5 mr-2" />
                        Side Business Analysis
                      </h3>
                      <div className="budget-analysis-subcard p-4 mb-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm budget-analysis-muted">
                            Potential P2P Income:
                          </span>
                          <span className="text-xl font-bold budget-analysis-stat-value">
                            {formatCurrency(analysis.side_business_analysis.potential_income)}
                          </span>
                        </div>
                        <p className="text-sm budget-analysis-body mb-4">
                          {analysis.side_business_analysis.transfers_analysis}
                        </p>
                        {analysis.side_business_analysis.questions &&
                          analysis.side_business_analysis.questions.length > 0 && (
                            <div className="mt-4 pt-4 border-t border-[hsl(43_76%_52%/0.25)]">
                              <h4 className="font-medium mb-2 budget-analysis-section-title">
                                Questions to Consider:
                              </h4>
                              <ul className="space-y-1">
                                {analysis.side_business_analysis.questions.map((q, i) => (
                                  <li
                                    key={i}
                                    className="text-sm budget-analysis-body flex items-start"
                                  >
                                    <span className="budget-analysis-highlight mr-2">•</span>
                                    {q}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                      </div>
                      {analysis.side_business_analysis.recommendations &&
                        analysis.side_business_analysis.recommendations.length > 0 && (
                          <div className="space-y-2">
                            <h4 className="font-medium budget-analysis-section-title">
                              Recommendations:
                            </h4>
                            {analysis.side_business_analysis.recommendations.map((rec, i) => (
                              <div key={i} className="budget-analysis-subcard p-3">
                                <p className="text-sm budget-analysis-body">{rec}</p>
                              </div>
                            ))}
                          </div>
                        )}
                    </div>
                  )}

                  {/* Subscription Analysis */}
                  {analysis.subscription_analysis && (
                    <div className="budget-analysis-section">
                      <h3 className="text-lg font-semibold mb-4 flex items-center budget-analysis-section-title">
                        <Activity className="h-5 w-5 mr-2" />
                        Subscription Analysis
                      </h3>
                      <div className="budget-analysis-subcard p-4 mb-4">
                        <div className="flex items-center justify-between mb-4">
                          <span className="text-sm budget-analysis-muted">
                            Total Subscription Spending:
                          </span>
                          <span className="text-xl font-bold budget-analysis-stat-value">
                            {formatCurrency(
                              analysis.subscription_analysis.total_subscription_spending
                            )}
                          </span>
                        </div>
                        {analysis.subscription_analysis.unaccounted_subscriptions &&
                          analysis.subscription_analysis.unaccounted_subscriptions.length > 0 && (
                            <div className="mb-4">
                              <h4 className="font-medium mb-2 budget-analysis-section-title">
                                Unaccounted Subscriptions:
                              </h4>
                              <div className="space-y-2">
                                {analysis.subscription_analysis.unaccounted_subscriptions.map(
                                  (sub, i) => (
                                    <div
                                      key={i}
                                      className="flex items-center justify-between p-2 budget-analysis-txn-row rounded"
                                    >
                                      <span className="text-sm font-medium">{sub.name}</span>
                                      <span className="text-sm budget-analysis-highlight font-semibold">
                                        {formatCurrency(sub.amount)}
                                      </span>
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          )}
                        {analysis.subscription_analysis.recommendations &&
                          analysis.subscription_analysis.recommendations.length > 0 && (
                            <div className="mt-4 pt-4 border-t border-[hsl(43_76%_52%/0.25)]">
                              <h4 className="font-medium mb-2 budget-analysis-section-title">
                                Recommendations:
                              </h4>
                              <ul className="space-y-1">
                                {analysis.subscription_analysis.recommendations.map((rec, i) => (
                                  <li
                                    key={i}
                                    className="text-sm budget-analysis-body flex items-start"
                                  >
                                    <span className="budget-analysis-highlight mr-2">•</span>
                                    {rec}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                      </div>
                    </div>
                  )}

                  {/* Goal Alignment */}
                  {analysis.goal_alignment && (
                    <div className="budget-analysis-section">
                      <h3 className="text-lg font-semibold mb-4 flex items-center budget-analysis-section-title">
                        <Target className="h-5 w-5 mr-2" />
                        Goal Alignment & Coaching
                      </h3>
                      {analysis.goal_alignment.connected_goals &&
                        analysis.goal_alignment.connected_goals.length > 0 && (
                          <div className="budget-analysis-subcard p-4 mb-4">
                            <h4 className="font-medium mb-2 budget-analysis-section-title">
                              Connected Goals:
                            </h4>
                            <div className="space-y-2">
                              {analysis.goal_alignment.connected_goals.map((goal, i) => (
                                <div key={i} className="p-2 budget-analysis-txn-row rounded">
                                  <div className="font-medium budget-analysis-body">
                                    {goal.title}
                                  </div>
                                  {goal.description && (
                                    <div className="text-sm budget-analysis-muted">
                                      {goal.description}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      {analysis.goal_alignment.income_goal_coaching &&
                        analysis.goal_alignment.income_goal_coaching.length > 0 && (
                          <div className="budget-analysis-subcard p-4 mb-4">
                            <h4 className="font-medium mb-2 budget-analysis-positive">
                              Income Goal Coaching:
                            </h4>
                            <ul className="space-y-1">
                              {analysis.goal_alignment.income_goal_coaching.map((coaching, i) => (
                                <li
                                  key={i}
                                  className="text-sm budget-analysis-body flex items-start"
                                >
                                  <span className="budget-analysis-positive mr-2">•</span>
                                  {coaching}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      {analysis.goal_alignment.budget_reduction_coaching &&
                        analysis.goal_alignment.budget_reduction_coaching.length > 0 && (
                          <div className="budget-analysis-subcard p-4 mb-4">
                            <h4 className="font-medium mb-2 budget-analysis-negative">
                              Budget Reduction Coaching:
                            </h4>
                            <ul className="space-y-1">
                              {analysis.goal_alignment.budget_reduction_coaching.map(
                                (coaching, i) => (
                                  <li
                                    key={i}
                                    className="text-sm budget-analysis-body flex items-start"
                                  >
                                    <span className="budget-analysis-negative mr-2">•</span>
                                    {coaching}
                                  </li>
                                )
                              )}
                            </ul>
                          </div>
                        )}
                      {analysis.goal_alignment.business_launch_recommendations &&
                        analysis.goal_alignment.business_launch_recommendations.length > 0 && (
                          <div className="budget-analysis-subcard p-4">
                            <h4 className="font-medium mb-2 budget-analysis-highlight">
                              Business Launch Recommendations:
                            </h4>
                            <ul className="space-y-1">
                              {analysis.goal_alignment.business_launch_recommendations.map(
                                (rec, i) => (
                                  <li
                                    key={i}
                                    className="text-sm budget-analysis-body flex items-start"
                                  >
                                    <span className="budget-analysis-highlight mr-2">•</span>
                                    {rec}
                                  </li>
                                )
                              )}
                            </ul>
                          </div>
                        )}
                    </div>
                  )}

                  {/* Expected Income/Expense Updates */}
                  {((analysis.budget_recommendations?.expected_income_updates?.length ?? 0) > 0 ||
                    (analysis.budget_recommendations?.expected_expense_updates?.length ?? 0) >
                      0) && (
                    <div className="budget-analysis-section">
                      <h3 className="text-lg font-semibold mb-4 flex items-center budget-analysis-section-title">
                        <Edit className="h-5 w-5 mr-2" />
                        Recommended Budget Updates
                      </h3>
                      {analysis.budget_recommendations?.expected_income_updates &&
                        analysis.budget_recommendations.expected_income_updates.length > 0 && (
                          <div className="mb-4">
                            <h4 className="font-medium budget-analysis-positive mb-2">
                              Income Updates:
                            </h4>
                            <div className="space-y-2">
                              {analysis.budget_recommendations.expected_income_updates.map(
                                (update, i) => (
                                  <div key={i} className="budget-analysis-subcard p-3">
                                    <div className="font-medium mb-1 budget-analysis-body">
                                      {update.suggestion}
                                    </div>
                                    <p className="text-sm budget-analysis-muted mb-1">
                                      {update.reasoning}
                                    </p>
                                    <span className="text-sm font-semibold budget-analysis-positive">
                                      Estimated: {formatCurrency(update.estimated_amount)}
                                    </span>
                                  </div>
                                )
                              )}
                            </div>
                          </div>
                        )}
                      {analysis.budget_recommendations?.expected_expense_updates &&
                        analysis.budget_recommendations.expected_expense_updates.length > 0 && (
                          <div>
                            <h4 className="font-medium budget-analysis-negative mb-2">
                              Expense Updates:
                            </h4>
                            <div className="space-y-2">
                              {analysis.budget_recommendations.expected_expense_updates.map(
                                (update, i) => (
                                  <div key={i} className="budget-analysis-subcard p-3">
                                    <div className="font-medium mb-1 budget-analysis-body">
                                      {update.suggestion}
                                    </div>
                                    <p className="text-sm budget-analysis-muted mb-1">
                                      {update.reasoning}
                                    </p>
                                    {update.current_amount && update.recommended_amount && (
                                      <div className="flex items-center space-x-4 text-sm budget-analysis-body">
                                        <span>
                                          Current:{' '}
                                          <span className="font-semibold budget-analysis-negative">
                                            {formatCurrency(update.current_amount)}
                                          </span>
                                        </span>
                                        <span>→</span>
                                        <span>
                                          Recommended:{' '}
                                          <span className="font-semibold budget-analysis-positive">
                                            {formatCurrency(update.recommended_amount)}
                                          </span>
                                        </span>
                                      </div>
                                    )}
                                    {update.estimated_amount && (
                                      <span className="text-sm font-semibold budget-analysis-negative">
                                        Estimated: {formatCurrency(update.estimated_amount)}
                                      </span>
                                    )}
                                  </div>
                                )
                              )}
                            </div>
                          </div>
                        )}
                    </div>
                  )}

                  {/* 30-Day Actuals Summary */}
                  {analysis.thirty_day_actuals && (
                    <div className="budget-analysis-section">
                      <h3 className="text-lg font-semibold mb-4 flex items-center budget-analysis-section-title">
                        <BarChart3 className="h-5 w-5 mr-2" />
                        30-Day Actuals Summary
                      </h3>
                      <p className="text-sm budget-analysis-body mb-4">
                        Actual spending and income for the most recent 30 days, matched from
                        transaction titles/descriptions into your expected categories (each
                        transaction counts once):
                      </p>
                      {analysis.thirty_day_actuals.categorization_stats && (
                        <div className="budget-analysis-meta mb-4 text-sm budget-analysis-body">
                          <p>
                            Matched{' '}
                            {analysis.thirty_day_actuals.categorization_stats.incomeAssigned} of{' '}
                            {analysis.thirty_day_actuals.categorization_stats.incomeTransactions}{' '}
                            income transactions and{' '}
                            {analysis.thirty_day_actuals.categorization_stats.expenseAssigned} of{' '}
                            {analysis.thirty_day_actuals.categorization_stats.expenseTransactions}{' '}
                            expense transactions.
                            {(analysis.thirty_day_actuals.categorization_stats.incomeUnassigned >
                              0 ||
                              analysis.thirty_day_actuals.categorization_stats.expenseUnassigned >
                                0) && (
                              <span className="block mt-2 budget-analysis-warning">
                                Some transactions did not match any expected category. Review the
                                Transactions tab: tag income/expense/transfer, add keyword rules,
                                then re-run analysis.
                              </span>
                            )}
                          </p>
                        </div>
                      )}

                      {/* Income Actuals */}
                      {analysis.thirty_day_actuals.income_actuals.length > 0 && (
                        <div className="mb-6">
                          <h4 className="font-semibold budget-analysis-positive mb-3">
                            Income Actuals
                          </h4>
                          <div className="space-y-2">
                            {analysis.thirty_day_actuals.income_actuals.map((item, i) => (
                              <div key={i} className="budget-analysis-subcard p-4">
                                <div className="flex items-center justify-between mb-2">
                                  <h5 className="font-medium budget-analysis-body">
                                    {item.category}
                                  </h5>
                                  <div className="text-right">
                                    <div className="text-lg font-bold budget-analysis-positive">
                                      {formatCurrency(item.actual)}
                                    </div>
                                    <div className="text-xs budget-analysis-muted">
                                      Expected: {formatCurrency(item.expected)}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center justify-between text-sm">
                                  <span
                                    className={`font-medium ${
                                      item.difference >= 0
                                        ? 'budget-analysis-positive'
                                        : 'budget-analysis-negative'
                                    }`}
                                  >
                                    Difference: {formatCurrency(item.difference)} (
                                    {item.percentage_difference?.toFixed(1) || '0'}%)
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Expense Actuals */}
                      {analysis.thirty_day_actuals.expense_actuals.length > 0 && (
                        <div>
                          <h4 className="font-semibold budget-analysis-negative mb-3">
                            Expense Actuals
                          </h4>
                          <div className="space-y-2">
                            {analysis.thirty_day_actuals.expense_actuals.map((item, i) => (
                              <div key={i} className="budget-analysis-subcard p-4">
                                <div className="flex items-center justify-between mb-2">
                                  <h5 className="font-medium budget-analysis-body">
                                    {item.category}
                                  </h5>
                                  <div className="text-right">
                                    <div className="text-lg font-bold budget-analysis-negative">
                                      {formatCurrency(item.actual)}
                                    </div>
                                    <div className="text-xs budget-analysis-muted">
                                      Expected: {formatCurrency(item.expected)}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center justify-between text-sm">
                                  <span
                                    className={`font-medium ${
                                      item.difference <= 0
                                        ? 'budget-analysis-positive'
                                        : 'budget-analysis-negative'
                                    }`}
                                  >
                                    Difference: {formatCurrency(item.difference)} (
                                    {item.percentage_difference?.toFixed(1) || '0'}%)
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Cross-Module Insights */}
                  {analysis.cross_module_insights && analysis.cross_module_insights.length > 0 && (
                    <div className="budget-analysis-section">
                      <h3 className="text-lg font-semibold mb-4 flex items-center budget-analysis-section-title">
                        <Zap className="h-5 w-5 mr-2" />
                        Cross-Module Insights
                      </h3>
                      <div className="space-y-2">
                        {analysis.cross_module_insights.map((insight, i) => (
                          <div key={i} className="budget-analysis-subcard p-3">
                            <p className="text-sm budget-analysis-body">{insight}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Top 5 Common Waste Areas Analysis */}
                  {analysis.waste_area_analysis && (
                    <div className="budget-analysis-section">
                      <h3 className="text-lg font-semibold mb-4 flex items-center budget-analysis-warning">
                        <AlertTriangle className="h-5 w-5 mr-2" />
                        Top 5 Common Waste Areas Analysis
                      </h3>
                      <p className="text-sm budget-analysis-body mb-4">
                        Based on research showing where consumers commonly waste money, here's your
                        spending in these areas:
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                        {/* Frequently Eating Out */}
                        <div className="budget-analysis-subcard p-4">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="font-semibold budget-analysis-body">
                              1. Frequently Eating Out
                            </h4>
                            <span className="text-lg font-bold budget-analysis-warning">
                              {formatCurrency(
                                analysis.waste_area_analysis.frequently_eating_out.total
                              )}
                            </span>
                          </div>
                          <p className="text-xs budget-analysis-muted mb-2">
                            {analysis.waste_area_analysis.frequently_eating_out.transaction_count}{' '}
                            transactions
                          </p>
                          {analysis.waste_area_analysis.frequently_eating_out.recommendations &&
                            analysis.waste_area_analysis.frequently_eating_out.recommendations
                              .length > 0 && (
                              <p className="text-sm budget-analysis-body">
                                {
                                  analysis.waste_area_analysis.frequently_eating_out
                                    .recommendations[0]
                                }
                              </p>
                            )}
                        </div>

                        {/* Impulse Online Buying */}
                        <div className="budget-analysis-subcard p-4">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="font-semibold budget-analysis-body">
                              2. Impulse Online Buying
                            </h4>
                            <span className="text-lg font-bold budget-analysis-warning">
                              {formatCurrency(
                                analysis.waste_area_analysis.impulse_online_buying.total
                              )}
                            </span>
                          </div>
                          <p className="text-xs budget-analysis-muted mb-2">
                            {analysis.waste_area_analysis.impulse_online_buying.transaction_count}{' '}
                            transactions
                          </p>
                          {analysis.waste_area_analysis.impulse_online_buying.recommendations &&
                            analysis.waste_area_analysis.impulse_online_buying.recommendations
                              .length > 0 && (
                              <p className="text-sm budget-analysis-body">
                                {
                                  analysis.waste_area_analysis.impulse_online_buying
                                    .recommendations[0]
                                }
                              </p>
                            )}
                        </div>

                        {/* Unused Memberships and Subscriptions */}
                        <div className="budget-analysis-subcard p-4">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="font-semibold budget-analysis-body">
                              3. Unused Memberships & Subscriptions
                            </h4>
                            <span className="text-lg font-bold budget-analysis-warning">
                              {formatCurrency(
                                analysis.waste_area_analysis.unused_memberships_subscriptions.total
                              )}
                            </span>
                          </div>
                          <p className="text-xs budget-analysis-muted mb-2">
                            {
                              analysis.waste_area_analysis.unused_memberships_subscriptions
                                .transaction_count
                            }{' '}
                            transactions
                          </p>
                          {analysis.waste_area_analysis.unused_memberships_subscriptions
                            .recommendations &&
                            analysis.waste_area_analysis.unused_memberships_subscriptions
                              .recommendations.length > 0 && (
                              <p className="text-sm budget-analysis-body">
                                {
                                  analysis.waste_area_analysis.unused_memberships_subscriptions
                                    .recommendations[0]
                                }
                              </p>
                            )}
                        </div>

                        {/* Convenience Foods and Drinks */}
                        <div className="budget-analysis-subcard p-4">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="font-semibold budget-analysis-body">
                              4. Convenience Foods & Drinks
                            </h4>
                            <span className="text-lg font-bold budget-analysis-warning">
                              {formatCurrency(
                                analysis.waste_area_analysis.convenience_foods_drinks.total
                              )}
                            </span>
                          </div>
                          <p className="text-xs budget-analysis-muted mb-2">
                            {
                              analysis.waste_area_analysis.convenience_foods_drinks
                                .transaction_count
                            }{' '}
                            transactions
                          </p>
                          {analysis.waste_area_analysis.convenience_foods_drinks.recommendations &&
                            analysis.waste_area_analysis.convenience_foods_drinks.recommendations
                              .length > 0 && (
                              <p className="text-sm budget-analysis-body">
                                {
                                  analysis.waste_area_analysis.convenience_foods_drinks
                                    .recommendations[0]
                                }
                              </p>
                            )}
                        </div>
                      </div>

                      {/* Food Waste */}
                      <div className="budget-analysis-subcard p-4 mb-4">
                        <div className="flex items-center justify-between mb-2">
                          <div>
                            <h4 className="font-semibold budget-analysis-body">
                              5. Food Waste (Estimated)
                            </h4>
                            {analysis.waste_area_analysis.food_waste.note && (
                              <p className="text-xs budget-analysis-muted mt-1">
                                {analysis.waste_area_analysis.food_waste.note}
                              </p>
                            )}
                          </div>
                          <span className="text-lg font-bold budget-analysis-warning">
                            {formatCurrency(analysis.waste_area_analysis.food_waste.total)}
                          </span>
                        </div>
                        <p className="text-xs budget-analysis-muted mb-2">
                          Based on{' '}
                          {formatCurrency(analysis.waste_area_analysis.food_waste.grocery_spending)}{' '}
                          in grocery spending (
                          {analysis.waste_area_analysis.food_waste.transaction_count} transactions)
                        </p>
                        {analysis.waste_area_analysis.food_waste.recommendations &&
                          analysis.waste_area_analysis.food_waste.recommendations.length > 0 && (
                            <p className="text-sm budget-analysis-body">
                              {analysis.waste_area_analysis.food_waste.recommendations[0]}
                            </p>
                          )}
                      </div>

                      {/* Total Waste Spending */}
                      <div className="budget-analysis-stat p-4">
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold budget-analysis-body">
                            Total Waste Areas Spending
                          </h4>
                          <span className="text-2xl font-bold budget-analysis-negative">
                            {formatCurrency(analysis.waste_area_analysis.total_waste_spending)}
                          </span>
                        </div>
                        <p className="text-sm budget-analysis-muted mt-2">
                          This represents potential savings opportunities across all 5 common waste
                          areas.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Savings Opportunities */}
                  <div className="budget-analysis-section">
                    <h3 className="text-lg font-semibold mb-4 flex items-center budget-analysis-section-title">
                      <Target className="h-5 w-5 mr-2" />
                      Savings Opportunities
                    </h3>
                    <div className="space-y-4">
                      {(analysis.savings_opportunities ?? []).map((opportunity, index) => (
                        <div key={index} className="budget-analysis-subcard p-4">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="font-medium budget-analysis-body">
                              {opportunity.category}
                            </h4>
                            <span className="text-sm budget-analysis-positive font-medium">
                              Save {formatCurrency(opportunity.potential_savings)} (
                              {opportunity.savings_percentage}%)
                            </span>
                          </div>
                          <p className="text-sm budget-analysis-muted mb-2">
                            Current spending: {formatCurrency(opportunity.current_spending)}
                          </p>
                          <p className="text-sm budget-analysis-body mb-2">
                            {opportunity.recommendation}
                          </p>
                          {opportunity.connection_to_goals && (
                            <p className="text-xs budget-analysis-highlight italic">
                              📍 {opportunity.connection_to_goals}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Actionable Insights */}
                  <div className="budget-analysis-section">
                    <h3 className="text-lg font-semibold mb-4 flex items-center budget-analysis-section-title">
                      <Star className="h-5 w-5 mr-2" />
                      Actionable Insights
                    </h3>
                    <div className="space-y-3">
                      {(analysis.actionable_insights ?? []).map((insight, index) => (
                        <div
                          key={index}
                          className="flex items-start space-x-3 p-3 budget-analysis-txn-row rounded-lg"
                        >
                          <span
                            className={`px-2 py-1 text-xs rounded-full font-medium ${getPriorityColor(insight.priority)}`}
                          >
                            {insight.priority.toUpperCase()}
                          </span>
                          <div className="flex-1">
                            <h4 className="font-medium budget-analysis-body">{insight.action}</h4>
                            <p className="text-sm budget-analysis-muted mb-1">{insight.impact}</p>
                            <p className="text-xs budget-analysis-muted">
                              Timeline: {insight.timeline}
                            </p>
                            {insight.connected_goal && (
                              <p className="text-xs budget-analysis-highlight mt-1">
                                🎯 Connected to goal: {insight.connected_goal}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Monthly Budget Suggestion */}
                  <div className="budget-analysis-section">
                    <h3 className="text-lg font-semibold mb-4 flex items-center budget-analysis-section-title">
                      <PieChart className="h-5 w-5 mr-2" />
                      Recommended Monthly Budget
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                      <div className="text-center p-4 budget-analysis-stat">
                        <div className="text-2xl font-bold budget-analysis-positive">
                          {formatCurrency(analysis.monthly_budget_suggestion?.total_income ?? 0)}
                        </div>
                        <div className="text-sm budget-analysis-muted">Total Income</div>
                      </div>
                      <div className="text-center p-4 budget-analysis-stat">
                        <div className="text-2xl font-bold budget-analysis-highlight">
                          {formatCurrency(
                            analysis.monthly_budget_suggestion?.recommended_expenses ?? 0
                          )}
                        </div>
                        <div className="text-sm budget-analysis-muted">Recommended Expenses</div>
                      </div>
                      <div className="text-center p-4 budget-analysis-stat">
                        <div className="text-2xl font-bold budget-analysis-stat-value">
                          {formatCurrency(
                            analysis.monthly_budget_suggestion?.recommended_savings ?? 0
                          )}
                        </div>
                        <div className="text-sm budget-analysis-muted">Recommended Savings</div>
                      </div>
                    </div>
                    <p className="text-sm budget-analysis-body">
                      {analysis.monthly_budget_suggestion?.breakdown ?? ''}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Settings Tab */}
        {activeTab === 'settings' && (
          <div className="space-y-6">
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h2 className="text-xl font-semibold mb-4 flex items-center">
                <Settings className="h-5 w-5 mr-2" />
                Budget Settings
              </h2>
              <div className="text-center py-8">
                <Settings className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">Settings Coming Soon</h3>
                <p className="text-gray-600">
                  Budget category management and customization options will be available here.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Manual Account Modal */}
      {showManualAccountModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold">
                {editingAccount ? 'Edit Manual Account' : 'Add Manual Account'}
              </h3>
              <button
                onClick={() => {
                  setShowManualAccountModal(false)
                  setEditingAccount(null)
                }}
                className="p-1 hover:bg-gray-100 rounded"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={manualAccountForm.institution_name}
                  onChange={(e) =>
                    setManualAccountForm({ ...manualAccountForm, institution_name: e.target.value })
                  }
                  placeholder="e.g., Schwab, Fidelity, Bank of America"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Account Name (Optional)
                </label>
                <input
                  type="text"
                  value={manualAccountForm.account_name}
                  onChange={(e) =>
                    setManualAccountForm({ ...manualAccountForm, account_name: e.target.value })
                  }
                  placeholder="e.g., 401k, Roth IRA, Mortgage"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Account Type <span className="text-red-500">*</span>
                </label>
                <select
                  value={manualAccountForm.account_type}
                  onChange={(e) =>
                    setManualAccountForm({
                      ...manualAccountForm,
                      account_type: e.target.value as any,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="investment">Investment (Stocks, IRA, 401k, etc.)</option>
                  <option value="loan">Loan (Student Loan, Mortgage, etc.)</option>
                  <option value="asset">Asset (Other assets)</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Amount <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={manualAccountForm.amount}
                  onChange={(e) =>
                    setManualAccountForm({ ...manualAccountForm, amount: e.target.value })
                  }
                  placeholder="Positive for assets, negative for debts"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Use positive values for assets (e.g., $50,000), negative for debts (e.g.,
                  -$200,000)
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  value={manualAccountForm.notes}
                  onChange={(e) =>
                    setManualAccountForm({ ...manualAccountForm, notes: e.target.value })
                  }
                  placeholder="Additional notes about this account"
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => {
                  setShowManualAccountModal(false)
                  setEditingAccount(null)
                }}
                className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveManualAccount}
                disabled={isLoading}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 flex items-center space-x-2"
              >
                <Save className="h-4 w-4" />
                <span>{isLoading ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Expected Income Modal */}
      {showIncomeModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold">
                {editingIncome ? 'Edit Expected Income' : 'Add Expected Income'}
              </h3>
              <button
                onClick={() => {
                  setShowIncomeModal(false)
                  setEditingIncome(null)
                }}
                className="p-1 hover:bg-gray-100 rounded"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Category <span className="text-red-500">*</span>
                </label>
                <div className="space-y-2">
                  <input
                    type="text"
                    value={incomeForm.category}
                    onChange={(e) => setIncomeForm({ ...incomeForm, category: e.target.value })}
                    placeholder="e.g., Job, Client Account, Real Estate, Dividends"
                    list="income-categories"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <datalist id="income-categories">
                    {incomeCategories.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                  <p className="text-xs text-gray-500">
                    Type your own category or select from suggestions (Job, Client Account, Real
                    Estate, Dividends, etc.)
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Amount <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={incomeForm.amount}
                  onChange={(e) => setIncomeForm({ ...incomeForm, amount: e.target.value })}
                  placeholder="0.00"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Frequency <span className="text-red-500">*</span>
                </label>
                <select
                  value={incomeForm.frequency}
                  onChange={(e) =>
                    setIncomeForm({
                      ...incomeForm,
                      frequency: e.target.value as any,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Biweekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="annually">Annually</option>
                  <option value="one-time">One-time</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  value={incomeForm.notes}
                  onChange={(e) => setIncomeForm({ ...incomeForm, notes: e.target.value })}
                  placeholder="Additional notes about this income source"
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => {
                  setShowIncomeModal(false)
                  setEditingIncome(null)
                }}
                className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveIncome}
                disabled={isLoading}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 flex items-center space-x-2"
              >
                <Save className="h-4 w-4" />
                <span>{isLoading ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Expected Expense Modal */}
      {showExpenseModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold">
                {editingExpense ? 'Edit Expected Expense' : 'Add Expected Expense'}
              </h3>
              <button
                onClick={() => {
                  setShowExpenseModal(false)
                  setEditingExpense(null)
                }}
                className="p-1 hover:bg-gray-100 rounded"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Category <span className="text-red-500">*</span>
                </label>
                <select
                  value={expenseForm.category}
                  onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select a category</option>
                  {expenseCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  Categories align with TurboTax business expense categories
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Amount <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                  placeholder="0.00"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Frequency <span className="text-red-500">*</span>
                </label>
                <select
                  value={expenseForm.frequency}
                  onChange={(e) =>
                    setExpenseForm({
                      ...expenseForm,
                      frequency: e.target.value as any,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Biweekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="annually">Annually</option>
                  <option value="one-time">One-time</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  value={expenseForm.notes}
                  onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })}
                  placeholder="Additional notes about this expense"
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => {
                  setShowExpenseModal(false)
                  setEditingExpense(null)
                }}
                className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveExpense}
                disabled={isLoading}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 flex items-center space-x-2"
              >
                <Save className="h-4 w-4" />
                <span>{isLoading ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Potential Income Modal */}
      {showPotentialIncomeModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold">
                {editingPotentialIncome ? 'Edit Potential Income' : 'Add Potential Income'}
              </h3>
              <button
                onClick={() => {
                  setShowPotentialIncomeModal(false)
                  setEditingPotentialIncome(null)
                }}
                className="p-1 hover:bg-gray-100 rounded"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Category <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={potentialIncomeForm.category}
                  onChange={(e) =>
                    setPotentialIncomeForm({ ...potentialIncomeForm, category: e.target.value })
                  }
                  placeholder="e.g., Bonus, Side project, Tax refund"
                  list="potential-income-categories"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <datalist id="potential-income-categories">
                  {incomeCategories.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Amount <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={potentialIncomeForm.amount}
                  onChange={(e) =>
                    setPotentialIncomeForm({ ...potentialIncomeForm, amount: e.target.value })
                  }
                  placeholder="0.00"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Expected timing <span className="text-red-500">*</span>
                </label>
                <select
                  value={potentialIncomeForm.months_out}
                  onChange={(e) =>
                    setPotentialIncomeForm({
                      ...potentialIncomeForm,
                      months_out: parseInt(e.target.value, 10) as 1 | 2 | 3,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value={1}>Within ~1 month</option>
                  <option value={2}>Within ~2 months</option>
                  <option value={3}>Within ~3 months</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  value={potentialIncomeForm.notes}
                  onChange={(e) =>
                    setPotentialIncomeForm({ ...potentialIncomeForm, notes: e.target.value })
                  }
                  placeholder="e.g., Expected if client renews contract"
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => {
                  setShowPotentialIncomeModal(false)
                  setEditingPotentialIncome(null)
                }}
                className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSavePotentialIncome}
                disabled={isLoading}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 flex items-center space-x-2"
              >
                <Save className="h-4 w-4" />
                <span>{isLoading ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Potential Expense Modal */}
      {showPotentialExpenseModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold">
                {editingPotentialExpense ? 'Edit Potential Spending' : 'Add Potential Spending'}
              </h3>
              <button
                onClick={() => {
                  setShowPotentialExpenseModal(false)
                  setEditingPotentialExpense(null)
                }}
                className="p-1 hover:bg-gray-100 rounded"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Category <span className="text-red-500">*</span>
                </label>
                <select
                  value={potentialExpenseForm.category}
                  onChange={(e) =>
                    setPotentialExpenseForm({ ...potentialExpenseForm, category: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select a category</option>
                  {expenseCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Amount <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={potentialExpenseForm.amount}
                  onChange={(e) =>
                    setPotentialExpenseForm({ ...potentialExpenseForm, amount: e.target.value })
                  }
                  placeholder="0.00"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Expected timing <span className="text-red-500">*</span>
                </label>
                <select
                  value={potentialExpenseForm.months_out}
                  onChange={(e) =>
                    setPotentialExpenseForm({
                      ...potentialExpenseForm,
                      months_out: parseInt(e.target.value, 10) as 1 | 2 | 3,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value={1}>Within ~1 month</option>
                  <option value={2}>Within ~2 months</option>
                  <option value={3}>Within ~3 months</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  value={potentialExpenseForm.notes}
                  onChange={(e) =>
                    setPotentialExpenseForm({ ...potentialExpenseForm, notes: e.target.value })
                  }
                  placeholder="e.g., Planned laptop upgrade"
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => {
                  setShowPotentialExpenseModal(false)
                  setEditingPotentialExpense(null)
                }}
                className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSavePotentialExpense}
                disabled={isLoading}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 flex items-center space-x-2"
              >
                <Save className="h-4 w-4" />
                <span>{isLoading ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Income Goal Modal */}
      {showIncomeGoalModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold">Add New Income Goal</h3>
              <button
                onClick={() => setShowIncomeGoalModal(false)}
                className="p-1 hover:bg-gray-100 rounded"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Goal Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={incomeGoalForm.title}
                  onChange={(e) => setIncomeGoalForm({ ...incomeGoalForm, title: e.target.value })}
                  placeholder="e.g., Launch Side Business, Increase Freelance Income"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description (Optional)
                </label>
                <textarea
                  value={incomeGoalForm.description}
                  onChange={(e) =>
                    setIncomeGoalForm({ ...incomeGoalForm, description: e.target.value })
                  }
                  placeholder="Describe your income goal in detail"
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Goal Type <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={incomeGoalForm.goal_type}
                    onChange={(e) =>
                      setIncomeGoalForm({
                        ...incomeGoalForm,
                        goal_type: e.target.value as any,
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
                  >
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Priority Level
                  </label>
                  <select
                    value={incomeGoalForm.priority_level}
                    onChange={(e) =>
                      setIncomeGoalForm({
                        ...incomeGoalForm,
                        priority_level: parseInt(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
                  >
                    <option value={1}>1 - Highest</option>
                    <option value={2}>2 - High</option>
                    <option value={3}>3 - Medium</option>
                    <option value={4}>4 - Low</option>
                    <option value={5}>5 - Lowest</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Target Value (USD) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={incomeGoalForm.target_value}
                  onChange={(e) =>
                    setIncomeGoalForm({ ...incomeGoalForm, target_value: e.target.value })
                  }
                  placeholder="0.00"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Enter the amount you want to earn per {incomeGoalForm.goal_type}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Target Date (Optional)
                </label>
                <input
                  type="date"
                  value={incomeGoalForm.target_date}
                  onChange={(e) =>
                    setIncomeGoalForm({ ...incomeGoalForm, target_date: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => setShowIncomeGoalModal(false)}
                className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveIncomeGoal}
                disabled={isLoading}
                className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50 flex items-center space-x-2"
              >
                <Save className="h-4 w-4" />
                <span>{isLoading ? 'Saving...' : 'Save Goal'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Budget Reduction Goal Modal */}
      {showBudgetReductionGoalModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold">Add Budget Reduction Goal</h3>
              <button
                onClick={() => setShowBudgetReductionGoalModal(false)}
                className="p-1 hover:bg-gray-100 rounded"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Goal Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={budgetReductionGoalForm.title}
                  onChange={(e) =>
                    setBudgetReductionGoalForm({
                      ...budgetReductionGoalForm,
                      title: e.target.value,
                    })
                  }
                  placeholder="e.g., Reduce Subscription Costs, Cut Meal Spending"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description (Optional)
                </label>
                <textarea
                  value={budgetReductionGoalForm.description}
                  onChange={(e) =>
                    setBudgetReductionGoalForm({
                      ...budgetReductionGoalForm,
                      description: e.target.value,
                    })
                  }
                  placeholder="Describe what expenses you want to reduce"
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Goal Type <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={budgetReductionGoalForm.goal_type}
                    onChange={(e) =>
                      setBudgetReductionGoalForm({
                        ...budgetReductionGoalForm,
                        goal_type: e.target.value as any,
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
                  >
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Priority Level
                  </label>
                  <select
                    value={budgetReductionGoalForm.priority_level}
                    onChange={(e) =>
                      setBudgetReductionGoalForm({
                        ...budgetReductionGoalForm,
                        priority_level: parseInt(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
                  >
                    <option value={1}>1 - Highest</option>
                    <option value={2}>2 - High</option>
                    <option value={3}>3 - Medium</option>
                    <option value={4}>4 - Low</option>
                    <option value={5}>5 - Lowest</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Target Reduction (USD) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={budgetReductionGoalForm.target_value}
                  onChange={(e) =>
                    setBudgetReductionGoalForm({
                      ...budgetReductionGoalForm,
                      target_value: e.target.value,
                    })
                  }
                  placeholder="0.00"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Enter the amount you want to reduce spending by per{' '}
                  {budgetReductionGoalForm.goal_type}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Target Date (Optional)
                </label>
                <input
                  type="date"
                  value={budgetReductionGoalForm.target_date}
                  onChange={(e) =>
                    setBudgetReductionGoalForm({
                      ...budgetReductionGoalForm,
                      target_date: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => setShowBudgetReductionGoalModal(false)}
                className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveBudgetReductionGoal}
                disabled={isLoading}
                className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50 flex items-center space-x-2"
              >
                <Save className="h-4 w-4" />
                <span>{isLoading ? 'Saving...' : 'Save Goal'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showSaveAnalysisModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="budget-analysis-tab w-full max-w-md rounded-lg budget-analysis-subcard p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold budget-analysis-section-title">Save Analysis</h3>
              <button
                type="button"
                onClick={() => setShowSaveAnalysisModal(false)}
                className="budget-analysis-outline-btn rounded p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-4 text-sm budget-analysis-muted">
              Saves this AI analysis with your selected date range and run details so you can reload
              it later.
            </p>
            <label className="mb-2 block text-sm font-medium budget-analysis-body">Name</label>
            <input
              type="text"
              value={saveAnalysisName}
              onChange={(e) => setSaveAnalysisName(e.target.value)}
              className="mb-6 w-full rounded-lg border border-[hsl(43_76%_52%/0.35)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(43_76%_52%)]"
              placeholder="Analysis name"
            />
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowSaveAnalysisModal(false)}
                className="budget-analysis-outline-btn rounded-lg px-4 py-2 text-sm transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void saveAnalysisToLibrary()}
                disabled={savingAnalysis}
                className="budget-analysis-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60"
              >
                {savingAnalysis ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {showLoadAnalysisModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="budget-analysis-tab max-h-[85vh] w-full max-w-lg overflow-hidden rounded-lg budget-analysis-subcard shadow-xl">
            <div className="flex items-center justify-between border-b border-[hsl(43_76%_52%/0.25)] px-6 py-4">
              <h3 className="text-lg font-semibold budget-analysis-section-title">
                Saved Analyses
              </h3>
              <button
                type="button"
                onClick={() => setShowLoadAnalysisModal(false)}
                className="budget-analysis-outline-btn rounded p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto px-6 py-4">
              {savedAnalyses.length === 0 ? (
                <p className="py-8 text-center text-sm budget-analysis-muted">
                  No saved analyses yet. Run an analysis and click Save Analysis.
                </p>
              ) : (
                <ul className="space-y-3">
                  {savedAnalyses.map((saved) => {
                    const score = saved.analysis_data?.analysis?.financial_health?.score
                    return (
                      <li key={saved.id} className="budget-analysis-card">
                        <div className="mb-2 font-medium budget-analysis-body">
                          {saved.name ||
                            saved.analysis_data?.name ||
                            `Analysis ${saved.analysis_period_start} – ${saved.analysis_period_end}`}
                        </div>
                        <div className="mb-3 text-xs budget-analysis-muted">
                          {saved.analysis_period_start} → {saved.analysis_period_end}
                          {typeof score === 'number' ? ` · Health score ${score}/100` : ''}
                          {' · '}
                          Saved {new Date(saved.created_at).toLocaleString()}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => applySavedAnalysis(saved)}
                            className="budget-analysis-btn-soft inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Load
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteSavedAnalysis(saved.id)}
                            className="budget-analysis-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
