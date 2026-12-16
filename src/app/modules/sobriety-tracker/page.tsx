'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  Award,
  BookOpen,
  Brain,
  Calendar,
  CheckCircle,
  DollarSign,
  Flame,
  Loader2,
  MapPin,
  Shield,
  Sparkles,
  Star,
  Trophy,
  Wine,
} from 'lucide-react'
import { RECOVERY_PRINCIPLES, AA_DISCLAIMER } from '@/lib/sobriety/aa-principles'
import { formatUsd } from '@/lib/sobriety/savings'
import { describeCorrelation } from '@/lib/sobriety/after-drink-biometrics'
import { addDays } from '@/lib/sobriety/streak'
import { sobrietyLocalDay } from '@/lib/sobriety/local-day'
import { reviewVisitDates } from '@/lib/sobriety/place-review'
import {
  IAM_PRESENT_HREF,
  FITNESS_STATS_HREF,
  BUDGET_TRANSACTIONS_HREF,
  type AfterDrinkBiometrics,
  type BarCandidate,
  type SobrietyDailyLog,
  type SobrietyDecisionLog,
  type SobrietyInfluencePlace,
  type SobrietyProfile,
  type SobrietyUserBadge,
} from '@/lib/sobriety/types'
import type { SobrietyBadgeDef } from '@/lib/sobriety/badges'
import type { SavingsResult } from '@/lib/sobriety/savings'

const MODULE_ID = 'sobriety-tracker'

type TabId = 'today' | 'log' | 'after' | 'savings' | 'steps' | 'awards' | 'places'

type Overview = {
  profile: SobrietyProfile
  logs: SobrietyDailyLog[]
  decisions: SobrietyDecisionLog[]
  places: SobrietyInfluencePlace[]
  highlightedPlaces: SobrietyInfluencePlace[]
  badges: { catalog: SobrietyBadgeDef[]; earned: SobrietyUserBadge[] }
  streak: number
  soberDays: number
  savings: SavingsResult
  todaysLog: SobrietyDailyLog | null
  afterDrink: AfterDrinkBiometrics[]
  recentRumination: boolean
  pointsPerSoberDay: number
  today: string
}

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'log', label: 'Log' },
  { id: 'after', label: 'After drinking' },
  { id: 'savings', label: 'Savings' },
  { id: 'steps', label: '12 Steps' },
  { id: 'awards', label: 'Awards' },
  { id: 'places', label: 'Places' },
]

const OFFSET_LABELS: Record<0 | 1 | 2, string> = {
  0: 'Day of drinking',
  1: 'Next day',
  2: 'Two days after',
}

function metricBox(label: string, value: string | number, empty = false) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-lg font-semibold ${empty ? 'text-slate-400' : 'text-slate-900'}`}>
        {value}
      </p>
    </div>
  )
}

export default function SobrietyTrackerPage() {
  const [data, setData] = useState<Overview | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [tab, setTab] = useState<TabId>('today')
  const [drinkCount, setDrinkCount] = useState(1)
  const [notes, setNotes] = useState('')
  const [cost, setCost] = useState(8)
  const [drinksPerWeek, setDrinksPerWeek] = useState(7)
  const [analyzing, setAnalyzing] = useState(false)
  const [candidates, setCandidates] = useState<BarCandidate[]>([])
  const [selectedPlaces, setSelectedPlaces] = useState<Record<string, boolean>>({})
  const [confirmedDrinks, setConfirmedDrinks] = useState<
    Record<string, { merchant: string; count: string }>
  >({})
  const [analysisMeta, setAnalysisMeta] = useState<{ live: number; cached: number } | null>(null)
  const [decisionDrafts, setDecisionDrafts] = useState<
    Record<string, { content: string; rumination: boolean }>
  >({})
  const [toast, setToast] = useState<string | null>(null)

  const load = useCallback(async () => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    const response = await fetch(`/api/sobriety-tracker?${new URLSearchParams({ timeZone })}`)
    if (!response.ok) throw new Error('Failed to load')
    const json = (await response.json()) as Overview
    setData(json)
    setCost(Number(json.profile.typical_drink_cost))
    setDrinksPerWeek(Number(json.profile.typical_drinks_per_week))
    setDrinkCount(json.todaysLog?.drink_count || 1)
    setNotes(json.todaysLog?.notes ?? '')
    const drafts: Record<string, { content: string; rumination: boolean }> = {}
    for (const d of json.decisions) {
      drafts[`${d.drink_date}:${d.day_offset}`] = {
        content: d.content,
        rumination: d.has_rumination,
      }
    }
    setDecisionDrafts(drafts)
  }, [])

  useEffect(() => {
    void fetch('/api/modules/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ moduleId: MODULE_ID }),
    })
    load()
      .catch((error) => console.error(error))
      .finally(() => setLoading(false))
  }, [load])

  const flash = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(null), 3500)
  }

  const submitDay = async (drank: boolean) => {
    if (!data) return
    setSaving(true)
    try {
      if (sobrietyLocalDay(Intl.DateTimeFormat().resolvedOptions().timeZone) !== data.today) {
        await load()
        flash('It’s a new day. Review today’s check-in before saving.')
        return
      }
      const response = await fetch('/api/sobriety-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          log_date: data.today,
          drank,
          drink_count: drank ? drinkCount : 0,
          notes: notes.trim() || null,
        }),
      })
      const json = await response.json()
      if (!response.ok) throw new Error(json.error || 'Save failed')
      await load()
      if (!drank && json.pointsAwarded) {
        flash(`Logged a sober day. +${json.pointsAwarded} points.`)
      } else if (drank) {
        flash('Drinking day saved. Honesty is part of recovery.')
        setTab('log')
      }
      if (json.newBadges?.length) flash(`New badge${json.newBadges.length > 1 ? 's' : ''} earned.`)
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  const saveProfile = async () => {
    setSaving(true)
    try {
      const response = await fetch('/api/sobriety-tracker/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          typical_drink_cost: cost,
          typical_drinks_per_week: drinksPerWeek,
          typical_drink_label: data?.profile.typical_drink_label || 'drink',
          sobriety_start_date: data?.profile.sobriety_start_date,
        }),
      })
      if (!response.ok) throw new Error('Could not save calculator')
      await load()
      flash('Savings settings saved.')
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  const saveDecision = async (drinkDate: string, dayOffset: 0 | 1 | 2) => {
    const key = `${drinkDate}:${dayOffset}`
    const draft = decisionDrafts[key] || { content: '', rumination: false }
    setSaving(true)
    try {
      const response = await fetch('/api/sobriety-tracker/decisions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          drink_date: drinkDate,
          day_offset: dayOffset,
          content: draft.content,
          has_rumination: draft.rumination,
        }),
      })
      if (!response.ok) throw new Error('Could not save decision')
      await load()
      flash(
        draft.rumination
          ? 'Saved. I Am Present is ready if you want to ground.'
          : 'Decision note saved.'
      )
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  const runAnalysis = async () => {
    setAnalyzing(true)
    try {
      const response = await fetch('/api/sobriety-tracker/analyze-places', { method: 'POST' })
      const json = await response.json()
      if (!response.ok) throw new Error(json.error || 'Analysis failed')
      setCandidates(json.candidates || [])
      setAnalysisMeta({
        live: json.liveTransactionCount || 0,
        cached: json.cachedMerchantCount || 0,
      })
      setSelectedPlaces({})
      setConfirmedDrinks({})
      if (!(json.candidates || []).length)
        flash('No likely bars or restaurants found in Budget Master.')
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Analysis failed')
    } finally {
      setAnalyzing(false)
    }
  }

  const confirmPlaces = async () => {
    const chosen = candidates.filter((c) => selectedPlaces[c.merchant_name] === true)
    if (!chosen.length) return
    const confirmations = Object.entries(confirmedDrinks)
    if (confirmations.some(([, { count }]) => !/^\d+$/.test(count) || +count < 1 || +count > 50)) {
      flash('Enter a whole drink count from 1 to 50 for each confirmed date.')
      return
    }
    setSaving(true)
    try {
      const response = await fetch('/api/sobriety-tracker/places', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          places: chosen.map((c) => ({
            merchant_name: c.merchant_name,
            category: c.category,
            visit_count: c.visit_count,
            total_spend: c.total_spend,
            last_seen_date: c.last_seen_date,
            sample_dates: c.sample_dates,
            transaction_ids: c.transaction_ids,
            confirmed_drinks: confirmations.flatMap(([date, { merchant, count }]) =>
              merchant === c.merchant_name ? [{ date, count: Number(count) }] : []
            ),
          })),
        }),
      })
      const json = await response.json()
      if (!response.ok) throw new Error(json.error || 'Could not save places')
      setCandidates([])
      setSelectedPlaces({})
      setConfirmedDrinks({})
      await load()
      flash(
        [
          'Influence places saved.',
          json.addedLogDates?.length ? `Added ${json.addedLogDates.length} confirmed day(s).` : '',
          json.unchangedLogDates?.length
            ? `Kept ${json.unchangedLogDates.length} existing check-in(s) unchanged.`
            : '',
        ]
          .filter(Boolean)
          .join(' ')
      )
      setTab('today')
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Could not save places')
    } finally {
      setSaving(false)
    }
  }

  const toggleHighlight = async (place: SobrietyInfluencePlace) => {
    try {
      const response = await fetch('/api/sobriety-tracker/places', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: place.id, highlighted: !place.highlighted }),
      })
      const json = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(json.error || 'Could not update highlight')
      }
      await load()
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Could not update highlight')
    }
  }

  const drinkDays = useMemo(() => (data?.logs || []).filter((l) => l.drank), [data])

  if (loading) {
    return (
      <div className="min-h-screen bg-[hsl(var(--brand-gold-50))] flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-10 w-10 animate-spin text-gold mx-auto mb-3" />
          <p className="text-slate-600">Loading Sobriety Tracker...</p>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[hsl(var(--brand-gold-50))] flex items-center justify-center p-6">
        <p className="text-slate-600">Could not load Sobriety Tracker.</p>
      </div>
    )
  }

  const earnedIds = new Set(data.badges.earned.map((b) => b.badge_id))
  const loggedDates = new Set(data.logs.map((log) => log.log_date))
  const showRumination =
    data.recentRumination || drinkDays.some((l) => l.log_date >= addDays(data.today, -2))
  const summary = (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {[
        { icon: Flame, value: data.streak, label: 'Sober streak' },
        { icon: Calendar, value: data.soberDays, label: 'Sober days logged' },
        {
          icon: Star,
          value: data.soberDays * data.pointsPerSoberDay,
          label: 'Points from sober days',
        },
        { icon: DollarSign, value: formatUsd(data.savings.savedToDate), label: 'Estimated saved' },
      ].map(({ icon: Icon, value, label }) => (
        <div key={label} className="bg-white rounded-xl border border-slate-200 p-4 text-center">
          <Icon className="h-6 w-6 text-gold mx-auto mb-1" />
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-xs text-slate-500">{label}</p>
        </div>
      ))}
    </div>
  )

  return (
    <div className="sobriety-tracker-module min-h-screen bg-gradient-to-b from-[hsl(var(--brand-gold-50))] via-white to-neutral-50">
      <div className="bg-white border-b border-[hsl(var(--brand-gold-200))]">
        <div className="container mx-auto px-6 py-6">
          <div className="flex items-center gap-4">
            <Link href="/modules">
              <button className="inline-flex items-center gap-2 text-sm font-medium h-9 rounded-md px-3 hover:bg-[hsl(var(--brand-gold-50))]">
                <ArrowLeft className="h-4 w-4" />
                Back to Stacks
              </button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
                <Shield className="h-8 w-8 text-gold" />
                Sobriety Tracker
              </h1>
              <p className="text-sm text-slate-600">
                Honest logging, recovery principles, and the money and energy you get back
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8 max-w-5xl space-y-6">
        {toast && (
          <div
            role="status"
            className="rounded-lg border border-[hsl(var(--brand-gold-200))] bg-[hsl(var(--brand-gold-50))] px-4 py-3 text-sm text-black"
          >
            {toast}
          </div>
        )}

        {tab !== 'today' && data.highlightedPlaces.length > 0 && (
          <section className="rounded-xl border-2 border-amber-300 bg-amber-50 p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <MapPin className="h-6 w-6 text-amber-700 mt-0.5" />
              <div className="flex-1">
                <h2 className="font-semibold text-amber-950">Places that may influence drinking</h2>
                <p className="text-sm text-amber-900 mb-3">
                  Keep these in view. They came from your Budget Master transactions and your
                  confirmation.
                </p>
                <div className="flex flex-wrap gap-2">
                  {data.highlightedPlaces.map((place) => (
                    <span
                      key={place.id}
                      className="inline-flex items-center gap-2 rounded-full bg-white border border-amber-300 px-3 py-1 text-sm text-amber-950"
                    >
                      <Wine className="h-3.5 w-3.5" />
                      {place.merchant_name}
                      <span className="text-xs text-amber-700">{place.category}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {tab !== 'today' && showRumination && (
          <section className="rounded-xl border border-sky-200 bg-sky-50 p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-3">
                <Sparkles className="h-6 w-6 text-sky-700 mt-0.5" />
                <div>
                  <h2 className="font-semibold text-sky-950">Ruminating after drinking?</h2>
                  <p className="text-sm text-sky-900">
                    I Am Present is built for looping thoughts, shame, and getting back to now.
                  </p>
                </div>
              </div>
              <Link
                href={IAM_PRESENT_HREF}
                className="inline-flex items-center justify-center rounded-md bg-sky-700 text-white px-4 py-2 text-sm font-medium hover:bg-sky-800"
              >
                Open I Am Present
              </Link>
            </div>
          </section>
        )}

        <div className="bg-white rounded-lg border border-slate-200 overflow-x-auto">
          <div className="flex min-w-max">
            {TABS.map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-4 py-3 text-sm font-medium border-b-2 ${
                  tab === item.id
                    ? 'border-gold text-[hsl(var(--brand-gold-700))]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'today' && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
            <h2 className="text-xl font-semibold text-slate-900">Today&apos;s check-in</h2>
            <p className="text-sm text-slate-500">
              {data.today} · {data.streak} day sober streak
            </p>
            <p className="text-sm text-slate-600">
              Each sober day automatically adds {data.pointsPerSoberDay} points to your daily
              points. If you drank, log it honestly — that unlocks after-effects, decision notes,
              and the Honesty badge.
            </p>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              aria-label="Optional check-in note"
              placeholder="Optional note about today"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              rows={3}
            />
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                disabled={saving}
                onClick={() => submitDay(false)}
                className="flex-1 rounded-lg bg-black text-white border border-gold py-3 font-medium hover:bg-neutral-800 disabled:opacity-60"
              >
                I did not drink
              </button>
              <div className="flex-1 flex gap-2">
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={drinkCount}
                  onChange={(e) => setDrinkCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-20 rounded-lg border border-slate-300 px-2 text-center"
                  aria-label="Drink count"
                />
                <button
                  disabled={saving}
                  onClick={() => submitDay(true)}
                  className="flex-1 rounded-lg border border-slate-300 py-3 font-medium hover:bg-slate-50 disabled:opacity-60"
                >
                  I drank this many
                </button>
              </div>
            </div>
            {data.todaysLog && (
              <p className="text-sm text-slate-500">
                Today is logged as{' '}
                {data.todaysLog.drank ? `${data.todaysLog.drink_count} drink(s)` : 'sober'}
                {data.todaysLog.points_awarded
                  ? ` · ${data.todaysLog.points_awarded} points awarded`
                  : ''}
                .
              </p>
            )}
            {showRumination && (
              <Link
                href={IAM_PRESENT_HREF}
                className="block text-sm font-medium text-sky-800 underline"
              >
                Open I Am Present for grounding
              </Link>
            )}
            {data.highlightedPlaces.length > 0 && (
              <button
                type="button"
                className="block text-sm font-medium text-amber-900 underline"
                onClick={() => setTab('places')}
              >
                Review {data.highlightedPlaces.length} highlighted place(s)
              </button>
            )}
          </section>
        )}

        {summary}

        {tab === 'log' && (
          <section className="space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h2 className="text-xl font-semibold mb-2">Drinking days and decisions</h2>
              <p className="text-sm text-slate-600 mb-4">
                For each drinking day, write the decisions you made that day and on the next two
                days. If thoughts start looping, mark rumination and open I Am Present.
              </p>
              {drinkDays.length === 0 ? (
                <p className="text-sm text-slate-500">No drinking days logged yet.</p>
              ) : (
                <div className="space-y-6">
                  {drinkDays.slice(0, 12).map((log) => (
                    <div key={log.id} className="rounded-lg border border-slate-200 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="font-medium">
                          {log.log_date} · {log.drink_count} drink{log.drink_count === 1 ? '' : 's'}
                        </p>
                        {log.source === 'budget_place' && (
                          <span className="text-xs rounded-full bg-amber-100 text-amber-800 px-2 py-0.5">
                            From Budget Master
                          </span>
                        )}
                      </div>
                      {([0, 1, 2] as const).map((offset) => {
                        const key = `${log.log_date}:${offset}`
                        const draft = decisionDrafts[key] || { content: '', rumination: false }
                        return (
                          <div key={key} className="space-y-2">
                            <label className="text-sm font-medium text-slate-700">
                              {OFFSET_LABELS[offset]} ({addDays(log.log_date, offset)})
                            </label>
                            <textarea
                              value={draft.content}
                              onChange={(e) =>
                                setDecisionDrafts((prev) => ({
                                  ...prev,
                                  [key]: { ...draft, content: e.target.value },
                                }))
                              }
                              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                              rows={2}
                              placeholder="What did you decide, avoid, or justify?"
                            />
                            <div className="flex items-center justify-between gap-3">
                              <label className="flex items-center gap-2 text-sm text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={draft.rumination}
                                  onChange={(e) =>
                                    setDecisionDrafts((prev) => ({
                                      ...prev,
                                      [key]: { ...draft, rumination: e.target.checked },
                                    }))
                                  }
                                />
                                I am ruminating
                              </label>
                              <div className="flex items-center gap-2">
                                {draft.rumination && (
                                  <Link
                                    href={IAM_PRESENT_HREF}
                                    className="text-sm text-sky-700 underline"
                                  >
                                    I Am Present
                                  </Link>
                                )}
                                <button
                                  disabled={saving || !draft.content.trim()}
                                  onClick={() => saveDecision(log.log_date, offset)}
                                  className="rounded-md bg-black text-white px-3 py-1.5 text-sm disabled:opacity-50"
                                >
                                  Save
                                </button>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h3 className="font-semibold mb-3">Recent days</h3>
              <div className="space-y-2">
                {data.logs.slice(0, 21).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between text-sm border-b border-slate-100 py-2"
                  >
                    <span>{log.log_date}</span>
                    <span className={log.drank ? 'text-amber-800' : 'text-gold'}>
                      {log.drank
                        ? `${log.drink_count} drink(s)`
                        : `Sober · +${log.points_awarded || data.pointsPerSoberDay} pts`}
                    </span>
                  </div>
                ))}
                {data.logs.length === 0 && (
                  <p className="text-sm text-slate-500">No days logged yet.</p>
                )}
              </div>
            </div>
          </section>
        )}

        {tab === 'after' && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-xl font-semibold">Fitness Stats after drinking</h2>
            <p className="text-sm text-slate-600">
              This reads stress and contextual energy from Fitness Tracker&apos;s Stats tab for the
              first and second day after each drinking log. Numbers are shown as recorded — no
              verdict is forced. A dip after drinking is common; let the data speak.
            </p>
            <Link
              href={FITNESS_STATS_HREF}
              className="text-sm text-[hsl(var(--brand-gold-700))] underline"
            >
              Open Fitness Tracker Stats
            </Link>
            {data.afterDrink.length === 0 ? (
              <p className="text-sm text-slate-500">
                Log a drinking day to compare the next two days of biometrics.
              </p>
            ) : (
              data.afterDrink.map((row) => {
                const note = describeCorrelation(row)
                return (
                  <div
                    key={row.drinkDate}
                    className="rounded-lg border border-slate-200 p-4 space-y-3"
                  >
                    <p className="font-medium">
                      Drank {row.drinkCount} on {row.drinkDate}
                    </p>
                    <div className="grid md:grid-cols-2 gap-3">
                      {[row.day1, row.day2].map((day, idx) => (
                        <div key={day.date} className="space-y-2">
                          <p className="text-sm font-medium text-slate-700">
                            Day {idx + 1} after · {day.date}
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            {metricBox(
                              'Stress /10',
                              day.stress_level ?? '—',
                              day.stress_level == null
                            )}
                            {metricBox(
                              'Contextual energy /10',
                              day.contextual_energy ?? '—',
                              day.contextual_energy == null
                            )}
                          </div>
                          {day.source === 'none' && (
                            <p className="text-xs text-slate-500">
                              No Stats data for this day yet.
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                    {note && (
                      <p className="text-sm text-slate-700 bg-slate-50 rounded-md p-3">{note}</p>
                    )}
                  </div>
                )
              })
            )}
          </section>
        )}

        {tab === 'savings' && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-xl font-semibold">Money kept by not drinking</h2>
            <p className="text-sm text-slate-600">
              Uses your typical drink cost and weekly count, times sober days logged. Adjust to
              match your real pattern.
            </p>
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="text-sm">
                Typical cost per drink
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={cost}
                  onChange={(e) => setCost(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="text-sm">
                Typical drinks per week
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={drinksPerWeek}
                  onChange={(e) => setDrinksPerWeek(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
                />
              </label>
            </div>
            <button
              onClick={saveProfile}
              disabled={saving}
              className="rounded-md bg-black text-white px-4 py-2 text-sm disabled:opacity-50"
            >
              Save as my baseline
            </button>
            <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-3">
              {metricBox('Per day', formatUsd(data.savings.dailyCost))}
              {metricBox('Per week', formatUsd(data.savings.weeklyCost))}
              {metricBox('Per year', formatUsd(data.savings.yearlyCost))}
              {metricBox('Saved so far', formatUsd(data.savings.savedToDate))}
            </div>
          </section>
        )}

        {tab === 'steps' && (
          <section className="space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h2 className="text-xl font-semibold flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-gold" />
                Twelve recovery principles
              </h2>
              <p className="text-sm text-slate-600 mt-2">{AA_DISCLAIMER}</p>
            </div>
            {RECOVERY_PRINCIPLES.map((step) => (
              <article
                key={step.number}
                className="bg-white rounded-xl border border-slate-200 p-5"
              >
                <h3 className="font-semibold text-slate-900">
                  {step.number}. {step.title}
                </h3>
                <p className="text-sm text-slate-700 mt-2">{step.summary}</p>
                <p className="text-sm text-[hsl(var(--brand-gold-700))] mt-2">
                  <span className="font-medium">Practice: </span>
                  {step.practice}
                </p>
              </article>
            ))}
          </section>
        )}

        {tab === 'awards' && (
          <section className="bg-white rounded-xl border border-slate-200 p-6">
            <h2 className="text-xl font-semibold flex items-center gap-2 mb-4">
              <Trophy className="h-5 w-5 text-amber-500" />
              Badges
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {data.badges.catalog.map((badge) => {
                const earned = earnedIds.has(badge.id)
                const earnedAt = data.badges.earned.find((b) => b.badge_id === badge.id)?.earned_at
                return (
                  <div
                    key={badge.id}
                    className={`rounded-lg border p-4 ${
                      earned
                        ? 'border-amber-300 bg-amber-50'
                        : 'border-slate-200 bg-slate-50 opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {earned ? (
                        <Award className="h-5 w-5 text-amber-600" />
                      ) : (
                        <Shield className="h-5 w-5 text-slate-400" />
                      )}
                      <p className="font-medium">{badge.name}</p>
                    </div>
                    <p className="text-sm text-slate-600 mt-1">{badge.description}</p>
                    {earnedAt && (
                      <p className="text-xs text-amber-800 mt-2">
                        Earned {new Date(earnedAt).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {tab === 'places' && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <Brain className="h-5 w-5 text-gold" />
              Budget Master place analysis
            </h2>
            <p className="text-sm text-slate-600">
              Review bars and restaurants found in Budget Master. A visit doesn’t tell us whether
              you drank. Saving a place won’t change your log; only dates you check below can be
              added, and existing check-ins stay unchanged.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={runAnalysis}
                disabled={analyzing}
                className="rounded-md bg-black text-white px-4 py-2 text-sm disabled:opacity-50 inline-flex items-center gap-2"
              >
                {analyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Brain className="h-4 w-4" />
                )}
                Analyze Budget Master
              </button>
              <Link
                href={BUDGET_TRANSACTIONS_HREF}
                className="text-sm text-[hsl(var(--brand-gold-700))] underline self-center"
              >
                Open Transactions
              </Link>
            </div>
            {analysisMeta && (
              <p className="text-xs text-slate-500">
                Scanned {analysisMeta.live} live transactions and {analysisMeta.cached} cached
                merchant rows.
              </p>
            )}
            {candidates.length > 0 && (
              <fieldset disabled={saving || analyzing} className="space-y-3">
                <legend className="sr-only">Review Budget Master places and visit dates</legend>
                {candidates.map((c) => {
                  const selected = selectedPlaces[c.merchant_name] === true
                  const dates = reviewVisitDates(c)
                  return (
                    <div
                      key={c.merchant_name}
                      className="rounded-lg border border-slate-200 p-3 space-y-3"
                    >
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={(e) => {
                            const checked = e.target.checked
                            setSelectedPlaces((prev) => ({ ...prev, [c.merchant_name]: checked }))
                            if (!checked) {
                              setConfirmedDrinks((prev) =>
                                Object.fromEntries(
                                  Object.entries(prev).filter(
                                    ([, entry]) => entry.merchant !== c.merchant_name
                                  )
                                )
                              )
                            }
                          }}
                        />
                        <span className="font-medium">
                          {c.merchant_name}{' '}
                          <span className="text-xs uppercase text-slate-500">{c.category}</span>
                        </span>
                      </label>
                      <p className="text-sm text-slate-600">{c.reason}</p>
                      <p className="text-xs text-slate-500">
                        {c.visit_count} visit(s) · {formatUsd(c.total_spend)} · {c.source} ·{' '}
                        {c.confidence} venue match
                      </p>
                      {selected && dates.length > 0 && (
                        <div className="space-y-2 border-t border-slate-200 pt-2">
                          <p className="text-xs font-medium text-slate-600">
                            Optional: confirm a drinking day
                          </p>
                          {dates.map((date) => {
                            const existing = loggedDates.has(date)
                            const confirmation = confirmedDrinks[date]
                            const checked = confirmation?.merchant === c.merchant_name && !existing
                            return (
                              <div key={date} className="flex flex-wrap items-center gap-3 text-sm">
                                <label className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    disabled={
                                      existing ||
                                      date > data.today ||
                                      Boolean(confirmation && !checked)
                                    }
                                    checked={checked}
                                    onChange={(e) => {
                                      const nextChecked = e.target.checked
                                      setConfirmedDrinks((prev) => {
                                        const next = { ...prev }
                                        if (nextChecked)
                                          next[date] = { merchant: c.merchant_name, count: '1' }
                                        else delete next[date]
                                        return next
                                      })
                                    }}
                                  />
                                  {existing
                                    ? `${date} · check-in already logged`
                                    : `I drank on ${date}`}
                                </label>
                                {checked && (
                                  <label className="flex items-center gap-2">
                                    Total drinks
                                    <input
                                      type="number"
                                      min={1}
                                      max={50}
                                      value={confirmation.count}
                                      className="w-16 rounded border border-slate-300 px-2 py-1"
                                      onChange={(e) => {
                                        const count = e.target.value
                                        setConfirmedDrinks((prev) => ({
                                          ...prev,
                                          [date]: { merchant: c.merchant_name, count },
                                        }))
                                      }}
                                    />
                                  </label>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
                <button
                  onClick={confirmPlaces}
                  disabled={saving || !Object.values(selectedPlaces).some(Boolean)}
                  className="rounded-md bg-amber-600 text-white px-4 py-2 text-sm disabled:opacity-50"
                >
                  {Object.keys(confirmedDrinks).length
                    ? 'Save places and confirmed check-ins'
                    : 'Save selected places only'}
                </button>
              </fieldset>
            )}
            {data.places.length > 0 && (
              <div className="pt-4 border-t border-slate-200 space-y-2">
                <h3 className="font-medium">Saved influence places</h3>
                {data.places.map((place) => (
                  <div key={place.id} className="flex items-center justify-between text-sm py-2">
                    <span>
                      {place.merchant_name}{' '}
                      {place.highlighted && (
                        <CheckCircle className="inline h-3.5 w-3.5 text-amber-600" />
                      )}
                    </span>
                    <button
                      onClick={() => toggleHighlight(place)}
                      className="text-[hsl(var(--brand-gold-700))] underline"
                    >
                      {place.highlighted ? 'Remove highlight' : 'Highlight'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <p className="text-xs text-slate-500 pb-8">
          Sobriety Tracker is a self-tracking tool, not medical care. If you are in crisis, contact
          local emergency services or the IASP resources at iasp.info.
        </p>
      </div>
    </div>
  )
}
