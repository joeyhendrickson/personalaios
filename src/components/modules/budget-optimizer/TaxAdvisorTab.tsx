'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Brain,
  Building2,
  Calendar,
  FileText,
  HelpCircle,
  Loader2,
  Plus,
  Save,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import {
  ACTIVITY_KIND_LABELS,
  BUCKET_LABELS,
  DEFAULT_TAX_PROFILE,
  FILING_STATUS_LABELS,
  FILING_TYPE_LABELS,
  TAX_ACTIVITY_KINDS,
  TAX_BUCKETS,
  TAX_FILING_STATUSES,
  TAX_FILING_TYPES,
  type TaxAdvisorActivity,
  type TaxAdvisorCategoryRule,
  type TaxAdvisorPlannedExpense,
  type TaxAdvisorProfile,
  type TaxAdvisorSettings,
  type TaxFilingType,
} from '@/lib/budget/tax-advisor/types'
import { US_STATES } from '@/lib/budget/tax-advisor/estimate'
import { calendarQuarter, quarterPlaybook } from '@/lib/budget/tax-advisor/quarter'
import type { TaxAdvisorReport } from '@/lib/budget/tax-advisor/types'
import type { TaxEstimate } from '@/lib/budget/tax-advisor/estimate'

type ReportPayload = {
  report: TaxAdvisorReport
  estimate: TaxEstimate
  ledger: {
    scheduleCIncome: number
    scheduleCExpense: number
    rentalIncome: number
    rentalExpense: number
    personalIncome: number
    federalTaxPaid: number
    stateTaxPaid: number
    unassignedIncome: number
    unassignedExpense: number
    byActivity: Array<{ name: string; kind: string; income: number; expense: number; net: number }>
  }
  progress: { today: string; daysElapsed: number; daysInYear: number }
  quarter: 1 | 2 | 3 | 4
  playbook: { title: string; stance: string; priorities: string[] }
  transaction_count: number
  generated_at?: string
}

function money(n: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n)
}

function newId(): string {
  return crypto.randomUUID()
}

export function TaxAdvisorTab() {
  const year = new Date().getFullYear()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [profile, setProfile] = useState<TaxAdvisorProfile>(DEFAULT_TAX_PROFILE(year))
  const [activities, setActivities] = useState<TaxAdvisorActivity[]>([])
  const [rules, setRules] = useState<TaxAdvisorCategoryRule[]>([])
  const [planned, setPlanned] = useState<TaxAdvisorPlannedExpense[]>([])
  const [payload, setPayload] = useState<ReportPayload | null>(null)
  const [answers, setAnswers] = useState<string[]>([])

  const quarter = calendarQuarter()
  const playbook = useMemo(
    () => payload?.playbook ?? quarterPlaybook(quarter, profile.tax_year + 1),
    [payload, quarter, profile.tax_year]
  )

  const settings = useMemo<TaxAdvisorSettings>(
    () => ({ profile, activities, rules, planned_expenses: planned }),
    [profile, activities, rules, planned]
  )

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/budget/tax-advisor/settings')
      const data = await response.json()
      if (!response.ok) {
        setError(data.error || 'Could not load Tax Advisor settings.')
        if (data.settings) applySettings(data.settings)
        return
      }
      applySettings(data.settings)
      if (data.last_report?.report) setPayload(data.last_report)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load Tax Advisor.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function applySettings(next: TaxAdvisorSettings) {
    setProfile(next.profile)
    setActivities(next.activities)
    setRules(next.rules)
    setPlanned(next.planned_expenses)
  }

  async function saveSettings() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/budget/tax-advisor/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      })
      const data = await response.json()
      if (!response.ok) {
        setError(data.error || 'Save failed.')
        return
      }
      applySettings(data.settings)
      setNotice('Tax profile saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.')
    } finally {
      setSaving(false)
    }
  }

  async function runReport() {
    setRunning(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/budget/tax-advisor/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...settings,
          answers: answers.filter(Boolean),
        }),
      })
      const data = await response.json()
      if (!response.ok) {
        setError(data.error || data.details || 'Report failed.')
        return
      }
      setPayload(data)
      setAnswers((data.report?.questions || []).map(() => ''))
      setNotice('Report generated from this year’s classified transactions.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Report failed.')
    } finally {
      setRunning(false)
    }
  }

  function toggleFilingType(type: TaxFilingType) {
    setProfile((prev) => {
      const has = prev.filing_types.includes(type)
      return {
        ...prev,
        filing_types: has
          ? prev.filing_types.filter((item) => item !== type)
          : [...prev.filing_types, type],
      }
    })
  }

  if (loading) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-10 text-center text-gray-600">
        <Loader2 className="h-6 w-6 animate-spin mx-auto mb-3" />
        Loading Tax Advisor…
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl font-semibold flex items-center">
              <FileText className="h-5 w-5 mr-2" />
              Tax Advisor
            </h2>
            <p className="text-sm text-gray-600 mt-1 max-w-3xl">
              Planning estimate for {profile.tax_year} from your tax profile and classified
              transactions. Not a filing, audit, or legal opinion. Ordinary-and-necessary business
              expenses only — lifestyle spend does not become a write-off because it is December.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void saveSettings()}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save profile
            </button>
            <button
              type="button"
              onClick={() => void runReport()}
              disabled={running}
              className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {running ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Brain className="h-4 w-4" />
              )}
              {running ? 'Reading the year…' : 'Generate tax report'}
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 mb-6">
          <div className="flex items-start gap-2">
            <Calendar className="h-4 w-4 mt-0.5 text-amber-800" />
            <div>
              <div className="font-medium text-amber-950">{playbook.title}</div>
              <p className="text-sm text-amber-900 mt-1">{playbook.stance}</p>
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 mt-0.5" />
            {error}
          </div>
        )}
        {notice && <p className="mb-4 text-sm text-green-700">{notice}</p>}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="text-sm">
            <span className="block font-medium text-gray-700 mb-1">Tax year</span>
            <input
              type="number"
              value={profile.tax_year}
              onChange={(e) =>
                setProfile((prev) => ({ ...prev, tax_year: Number(e.target.value) || year }))
              }
              className="w-full rounded-md border border-gray-300 px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="block font-medium text-gray-700 mb-1">Filing status</span>
            <select
              value={profile.filing_status}
              onChange={(e) =>
                setProfile((prev) => ({
                  ...prev,
                  filing_status: e.target.value as TaxAdvisorProfile['filing_status'],
                }))
              }
              className="w-full rounded-md border border-gray-300 px-3 py-2"
            >
              {TAX_FILING_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {FILING_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="block font-medium text-gray-700 mb-1">State</span>
            <select
              value={profile.state}
              onChange={(e) => setProfile((prev) => ({ ...prev, state: e.target.value }))}
              className="w-full rounded-md border border-gray-300 px-3 py-2"
            >
              <option value="">Select state</option>
              {US_STATES.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4">
          <div className="text-sm font-medium text-gray-700 mb-2">Filing types</div>
          <div className="flex flex-wrap gap-3">
            {TAX_FILING_TYPES.map((type) => (
              <label key={type} className="inline-flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={profile.filing_types.includes(type)}
                  onChange={() => toggleFilingType(type)}
                />
                {FILING_TYPE_LABELS[type]}
              </label>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
          {(
            [
              ['w2_income_ytd', 'W-2 wages YTD'],
              ['federal_withheld_ytd', 'Federal withheld YTD'],
              ['state_withheld_ytd', 'State withheld YTD'],
              ['federal_estimated_paid', 'Federal estimates paid'],
              ['state_estimated_paid', 'State estimates paid'],
              ['dependents', 'Dependents'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="text-sm">
              <span className="block font-medium text-gray-700 mb-1">{label}</span>
              <input
                type="number"
                value={profile[key]}
                onChange={(e) =>
                  setProfile((prev) => ({ ...prev, [key]: Number(e.target.value) || 0 }))
                }
                className="w-full rounded-md border border-gray-300 px-3 py-2"
              />
            </label>
          ))}
        </div>

        <label className="block text-sm mt-4">
          <span className="block font-medium text-gray-700 mb-1">Notes for the advisor</span>
          <textarea
            value={profile.notes}
            onChange={(e) => setProfile((prev) => ({ ...prev, notes: e.target.value }))}
            rows={2}
            className="w-full rounded-md border border-gray-300 px-3 py-2"
            placeholder="Multiple Schedule C businesses, rentals, consulting retainers, equipment you already know you need…"
          />
        </label>
        <label className="inline-flex items-center gap-2 text-sm text-gray-700 mt-3">
          <input
            type="checkbox"
            checked={profile.include_qbi}
            onChange={(e) => setProfile((prev) => ({ ...prev, include_qbi: e.target.checked }))}
          />
          Include simplified 20% QBI in the estimate
        </label>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold flex items-center">
            <Building2 className="h-4 w-4 mr-2" />
            Businesses, rentals, and keywords
          </h3>
          <button
            type="button"
            onClick={() =>
              setActivities((prev) => [
                ...prev,
                {
                  id: newId(),
                  name: '',
                  kind: 'schedule_c',
                  keywords: [],
                  notes: '',
                  sort_order: prev.length,
                },
              ])
            }
            className="inline-flex items-center gap-1 text-sm text-blue-700"
          >
            <Plus className="h-4 w-4" />
            Add activity
          </button>
        </div>
        <p className="text-sm text-gray-600 mb-4">
          Name each Schedule C and rental. Keywords (Stripe, tenant names, property addresses,
          merchant names) attach this year’s transactions to that filing.
        </p>
        <div className="space-y-3">
          {activities.length === 0 && (
            <p className="text-sm text-gray-500">
              Add at least one Schedule C and one Schedule E if those are how you file.
            </p>
          )}
          {activities.map((activity, index) => (
            <div
              key={activity.id || index}
              className="grid grid-cols-1 md:grid-cols-12 gap-2 border border-gray-200 rounded-lg p-3"
            >
              <input
                value={activity.name}
                placeholder="Advisory LLC"
                onChange={(e) =>
                  setActivities((prev) =>
                    prev.map((row, i) => (i === index ? { ...row, name: e.target.value } : row))
                  )
                }
                className="md:col-span-4 rounded-md border border-gray-300 px-3 py-2 text-sm"
              />
              <select
                value={activity.kind}
                onChange={(e) =>
                  setActivities((prev) =>
                    prev.map((row, i) =>
                      i === index
                        ? { ...row, kind: e.target.value as TaxAdvisorActivity['kind'] }
                        : row
                    )
                  )
                }
                className="md:col-span-2 rounded-md border border-gray-300 px-3 py-2 text-sm"
              >
                {TAX_ACTIVITY_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {ACTIVITY_KIND_LABELS[kind]}
                  </option>
                ))}
              </select>
              <input
                value={activity.keywords.join(', ')}
                placeholder="stripe, acme, 14 oak st"
                onChange={(e) =>
                  setActivities((prev) =>
                    prev.map((row, i) =>
                      i === index
                        ? {
                            ...row,
                            keywords: e.target.value
                              .split(',')
                              .map((part) => part.trim())
                              .filter(Boolean),
                          }
                        : row
                    )
                  )
                }
                className="md:col-span-5 rounded-md border border-gray-300 px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => setActivities((prev) => prev.filter((_, i) => i !== index))}
                className="md:col-span-1 text-gray-500 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4 mx-auto" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold">Tax category rules</h3>
          <button
            type="button"
            onClick={() =>
              setRules((prev) => [
                ...prev,
                { id: newId(), keyword: '', bucket: 'schedule_c_expense', activity_id: null },
              ])
            }
            className="inline-flex items-center gap-1 text-sm text-blue-700"
          >
            <Plus className="h-4 w-4" />
            Add rule
          </button>
        </div>
        <div className="space-y-2">
          {rules.map((rule, index) => (
            <div key={rule.id || index} className="grid grid-cols-1 md:grid-cols-12 gap-2">
              <input
                value={rule.keyword}
                placeholder="merchant or memo"
                onChange={(e) =>
                  setRules((prev) =>
                    prev.map((row, i) => (i === index ? { ...row, keyword: e.target.value } : row))
                  )
                }
                className="md:col-span-4 rounded-md border border-gray-300 px-3 py-2 text-sm"
              />
              <select
                value={rule.bucket}
                onChange={(e) =>
                  setRules((prev) =>
                    prev.map((row, i) =>
                      i === index
                        ? { ...row, bucket: e.target.value as TaxAdvisorCategoryRule['bucket'] }
                        : row
                    )
                  )
                }
                className="md:col-span-4 rounded-md border border-gray-300 px-3 py-2 text-sm"
              >
                {TAX_BUCKETS.map((bucket) => (
                  <option key={bucket} value={bucket}>
                    {BUCKET_LABELS[bucket]}
                  </option>
                ))}
              </select>
              <select
                value={rule.activity_id || ''}
                onChange={(e) =>
                  setRules((prev) =>
                    prev.map((row, i) =>
                      i === index ? { ...row, activity_id: e.target.value || null } : row
                    )
                  )
                }
                className="md:col-span-3 rounded-md border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="">Any activity</option>
                {activities.map((activity) => (
                  <option key={activity.id} value={activity.id}>
                    {activity.name || 'Untitled'}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setRules((prev) => prev.filter((_, i) => i !== index))}
                className="md:col-span-1 text-gray-500 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4 mx-auto" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold">Expected remaining expenses this year</h3>
          <button
            type="button"
            onClick={() =>
              setPlanned((prev) => [
                ...prev,
                { id: newId(), name: '', amount: 0, notes: '', activity_id: null },
              ])
            }
            className="inline-flex items-center gap-1 text-sm text-blue-700"
          >
            <Plus className="h-4 w-4" />
            Add expense
          </button>
        </div>
        <p className="text-sm text-gray-600 mb-3">
          Equipment, software, repairs, contractors, or marketing you still expect to pay this year.
          These lower the estimate before the advisor asks what else you might need.
        </p>
        <div className="space-y-2">
          {planned.map((expense, index) => (
            <div key={expense.id || index} className="grid grid-cols-1 md:grid-cols-12 gap-2">
              <input
                value={expense.name}
                placeholder="Laptop / roof repair / ads"
                onChange={(e) =>
                  setPlanned((prev) =>
                    prev.map((row, i) => (i === index ? { ...row, name: e.target.value } : row))
                  )
                }
                className="md:col-span-4 rounded-md border border-gray-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                value={expense.amount || ''}
                onChange={(e) =>
                  setPlanned((prev) =>
                    prev.map((row, i) =>
                      i === index ? { ...row, amount: Number(e.target.value) || 0 } : row
                    )
                  )
                }
                className="md:col-span-2 rounded-md border border-gray-300 px-3 py-2 text-sm"
              />
              <select
                value={expense.activity_id || ''}
                onChange={(e) =>
                  setPlanned((prev) =>
                    prev.map((row, i) =>
                      i === index ? { ...row, activity_id: e.target.value || null } : row
                    )
                  )
                }
                className="md:col-span-3 rounded-md border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="">Schedule C (default)</option>
                {activities.map((activity) => (
                  <option key={activity.id} value={activity.id}>
                    {activity.name || 'Untitled'}
                  </option>
                ))}
              </select>
              <input
                value={expense.notes}
                placeholder="Why this is ordinary and necessary"
                onChange={(e) =>
                  setPlanned((prev) =>
                    prev.map((row, i) => (i === index ? { ...row, notes: e.target.value } : row))
                  )
                }
                className="md:col-span-2 rounded-md border border-gray-300 px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => setPlanned((prev) => prev.filter((_, i) => i !== index))}
                className="md:col-span-1 text-gray-500 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4 mx-auto" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {payload && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <DueCard
              label="Federal still due"
              value={payload.estimate.federalDue}
              note={payload.report.federal_due_commentary}
            />
            <DueCard
              label="State still due"
              value={payload.estimate.stateDue}
              note={payload.report.state_due_commentary}
            />
            <DueCard
              label="Self-employment tax"
              value={payload.estimate.seTax}
              note={payload.report.se_due_commentary}
            />
            <DueCard
              label="Personal income tax"
              value={payload.estimate.personalIncomeTax}
              note={payload.report.personal_due_commentary}
            />
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="font-semibold mb-2">Where the year stands</h3>
            <p className="text-sm text-gray-700 mb-4">{payload.report.situation}</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
              <Stat
                label="Schedule C net"
                value={payload.ledger.scheduleCIncome - payload.ledger.scheduleCExpense}
              />
              <Stat
                label="Schedule E net"
                value={payload.ledger.rentalIncome - payload.ledger.rentalExpense}
              />
              <Stat label="Taxable income (est.)" value={payload.estimate.taxableIncome} />
              <Stat label="Combined remaining" value={payload.estimate.combinedDue} />
            </div>
            <p className="text-xs text-gray-500 mt-3">
              {payload.transaction_count} transactions · day {payload.progress.daysElapsed} of{' '}
              {payload.progress.daysInYear} · AGI {money(payload.estimate.agi)} · QBI{' '}
              {money(payload.estimate.qbiDeduction)} · {payload.estimate.stateLabel}
            </p>
          </div>

          {payload.ledger.byActivity.length > 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h3 className="font-semibold mb-3">By activity</h3>
              <div className="space-y-2">
                {payload.ledger.byActivity.map((row) => (
                  <div
                    key={row.name}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-gray-100 px-3 py-2 text-sm"
                  >
                    <span className="font-medium">
                      {row.name} <span className="text-gray-500 font-normal">({row.kind})</span>
                    </span>
                    <span>
                      In {money(row.income)} · Out {money(row.expense)} · Net {money(row.net)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="font-semibold flex items-center mb-3">
              <HelpCircle className="h-4 w-4 mr-2" />
              Questions that change the year
            </h3>
            <div className="space-y-4">
              {payload.report.questions.map((item, index) => (
                <div key={index} className="border border-gray-200 rounded-lg p-3">
                  <div className="text-sm font-medium text-gray-900">{item.question}</div>
                  <p className="text-xs text-gray-500 mt-1">{item.why_it_matters}</p>
                  <textarea
                    value={answers[index] || ''}
                    onChange={(e) =>
                      setAnswers((prev) => {
                        const next = [...prev]
                        next[index] = e.target.value
                        return next
                      })
                    }
                    rows={2}
                    className="mt-2 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                    placeholder="Answer, then regenerate so it is in the next pass."
                  />
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void runReport()}
              disabled={running}
              className="mt-4 inline-flex items-center gap-2 rounded-md border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              {running ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Brain className="h-4 w-4" />
              )}
              Regenerate with answers
            </button>
          </div>

          {payload.report.purchase_opportunities.length > 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h3 className="font-semibold flex items-center mb-3">
                <TrendingUp className="h-4 w-4 mr-2" />
                Purchases that grow operations and can lower this year’s profit
              </h3>
              <div className="space-y-3">
                {payload.report.purchase_opportunities.map((item, index) => (
                  <div key={index} className="rounded-lg border border-gray-200 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="font-medium">{item.title}</div>
                      <div className="text-sm font-semibold text-green-700 whitespace-nowrap">
                        {money(item.estimated_amount)}
                      </div>
                    </div>
                    <p className="text-sm text-gray-700 mt-1">{item.tax_impact}</p>
                    <p className="text-sm text-gray-600 mt-1">{item.growth_impact}</p>
                    {item.timing && (
                      <p className="text-xs text-gray-500 mt-1">Timing: {item.timing}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h3 className="font-semibold mb-2">This quarter</h3>
              <ul className="space-y-2 text-sm text-gray-700">
                {payload.report.quarter_actions.map((item, index) => (
                  <li key={index}>• {item}</li>
                ))}
              </ul>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h3 className="font-semibold mb-2">{profile.tax_year + 1} Q1 pipeline</h3>
              <ul className="space-y-2 text-sm text-gray-700">
                {payload.report.next_year_pipeline.map((item, index) => (
                  <li key={index}>• {item}</li>
                ))}
              </ul>
            </div>
          </div>

          {payload.report.caveats.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <div className="font-medium mb-1">Caveats</div>
              <ul className="space-y-1">
                {payload.report.caveats.map((item, index) => (
                  <li key={index}>• {item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function DueCard({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <div className="text-xs uppercase tracking-wide text-gray-500">{label}</div>
      <div
        className={`text-2xl font-semibold mt-1 ${value > 0 ? 'text-red-700' : 'text-green-700'}`}
      >
        {money(value)}
      </div>
      {note && <p className="text-xs text-gray-600 mt-2">{note}</p>}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-gray-50 px-3 py-2">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="font-semibold">{money(value)}</div>
    </div>
  )
}
