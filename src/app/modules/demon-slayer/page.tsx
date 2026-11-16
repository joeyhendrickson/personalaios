'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Shield,
  Sword,
} from 'lucide-react'
import {
  DS_STEPS,
  GAP_BEHAVIOR_IDS,
  type DsContextSnapshot,
  type DsHabitOption,
  type DsPhaseData,
  type DsRecommendation,
  type DsSession,
  type DsStep,
} from '@/lib/demon-slayer/types'

const MODULE_ID = 'demon-slayer'

const GAP_LABELS: Record<(typeof GAP_BEHAVIOR_IDS)[number], string> = {
  avoidance: 'Avoiding goals / responsibilities',
  substances: 'Alcohol or substances',
  screens: 'Doomscroll / excessive screens',
  oversleep: 'Oversleeping or irregular sleep',
  conflict: 'Conflict or relationship stress',
  overwhelm: 'Overwhelm / shutdown',
  rumination: 'Thought loops / rumination',
  isolation: 'Withdrawing from people',
  other: 'Something else',
}

const STEP_META: Record<DsStep, { label: string; title: string; hint: string }> = {
  welcome: {
    label: 'Welcome',
    title: 'Welcome back — no lecture',
    hint: 'Absence often means fear or a blurry vision, not that you stopped caring. We start with what LifeStacks already knows you did well.',
  },
  gap_map: {
    label: 'Gap',
    title: 'What filled the space?',
    hint: 'Check what showed up while you were quiet. No shame — just honest pattern recognition.',
  },
  trigger_chain: {
    label: 'Triggers',
    title: 'Event → emotion → behavior',
    hint: 'Name what started the slide, what you felt, and what you did instead of your habits.',
  },
  sabotage_decode: {
    label: 'Decode',
    title: 'What the behavior was protecting',
    hint: 'Self-sabotage is often protection from a named fear. One sentence is enough.',
  },
  vision_recall: {
    label: 'Vision',
    title: 'Remember where you are going',
    hint: 'Downfall commonly includes losing sight of the future. Refresh or reaffirm your vision.',
  },
  loop_router: {
    label: 'Route',
    title: 'Break the loop',
    hint: 'Open a specialist stack if the pattern needs deeper work — especially rumination.',
  },
  recommit: {
    label: 'Re-commit',
    title: 'One habit, one action',
    hint: 'Reconnect to the value of habits through fears → actions. Pick proof you can do today.',
  },
  complete: {
    label: 'Close',
    title: 'You are back in the fight',
    hint: 'Your session is saved for the Advisor. The board is where the life you want gets built.',
  },
}

export default function DemonSlayerPage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [session, setSession] = useState<DsSession | null>(null)
  const [context, setContext] = useState<DsContextSnapshot | null>(null)
  const [habits, setHabits] = useState<DsHabitOption[]>([])
  const [step, setStep] = useState<DsStep>('welcome')
  const [phaseData, setPhaseData] = useState<DsPhaseData | null>(null)
  const saveTimer = useRef<number | null>(null)
  const latestRef = useRef({ session, phaseData, step })
  latestRef.current = { session, phaseData, step }

  useEffect(() => {
    void fetch('/api/modules/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ moduleId: MODULE_ID }),
    })
  }, [])

  const applySession = useCallback((s: DsSession | null) => {
    if (!s) return
    setSession(s)
    setStep(s.status)
    setPhaseData(s.phase_data)
  }, [])

  const persist = useCallback(
    async (nextStatus?: DsStep, patch?: Partial<DsPhaseData>) => {
      const current = latestRef.current
      if (!current.session) return null
      setSaving(true)
      setError(null)
      try {
        const res = await fetch('/api/modules/demon-slayer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: current.session.id,
            status: nextStatus ?? current.step,
            phaseData: { ...current.phaseData, ...patch },
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Could not save')
        applySession(data.session)
        if (data.context) setContext(data.context)
        return data.session as DsSession
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not save')
        return null
      } finally {
        setSaving(false)
      }
    },
    [applySession]
  )

  const scheduleSave = useCallback(
    (patch?: Partial<DsPhaseData>) => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current)
      saveTimer.current = window.setTimeout(() => {
        void persist(undefined, patch)
      }, 700)
    },
    [persist]
  )

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/modules/demon-slayer')
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Failed to load')
        if (cancelled) return
        setContext(data.context)
        setHabits(data.habits ?? [])
        if (data.session) {
          applySession(data.session)
        } else {
          const created = await fetch('/api/modules/demon-slayer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ startNew: true }),
          })
          const createdData = await created.json()
          if (!created.ok) throw new Error(createdData.error || 'Failed to start')
          setContext(createdData.context)
          setHabits(createdData.habits ?? [])
          applySession(createdData.session)
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [applySession])

  const recommendations: DsRecommendation[] = session?.recommendations ?? []

  const advance = async () => {
    const idx = DS_STEPS.indexOf(step)
    if (idx < 0 || idx >= DS_STEPS.length - 1) return
    const next = DS_STEPS[idx + 1]
    const saved = await persist(next)
    if (saved) setStep(next)
  }

  const back = async () => {
    const idx = DS_STEPS.indexOf(step)
    if (idx <= 0) return
    const prev = DS_STEPS[idx - 1]
    const saved = await persist(prev)
    if (saved) setStep(prev)
  }

  const finish = async () => {
    if (!session) return
    setBusy(true)
    setError(null)
    try {
      await persist('recommit')
      const res = await fetch('/api/modules/demon-slayer/conclude', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: session.id, createTask: true }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not finish')
      applySession(data.session)
      setStep('complete')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not finish')
    } finally {
      setBusy(false)
    }
  }

  const canAdvance = useMemo(() => {
    if (!phaseData) return false
    switch (step) {
      case 'gap_map':
        return phaseData.gap_behaviors.length > 0 || phaseData.gap_notes.trim().length > 0
      case 'trigger_chain':
        return (
          phaseData.trigger_event.trim().length > 0 &&
          phaseData.replacement_behavior.trim().length > 0
        )
      case 'sabotage_decode':
        return phaseData.protected_fear.trim().length > 0
      case 'vision_recall':
        return (phaseData.vision_refreshed || context?.vision || '').trim().length > 0
      case 'recommit':
        return (
          phaseData.recommit_action_title.trim().length > 0 &&
          (phaseData.recommit_habit_title.trim().length > 0 || Boolean(phaseData.recommit_habit_id))
        )
      default:
        return true
    }
  }, [step, phaseData, context?.vision])

  const patchPhase = (patch: Partial<DsPhaseData>) => {
    setPhaseData((prev) => (prev ? { ...prev, ...patch } : prev))
    scheduleSave(patch)
  }

  const toggleGap = (id: (typeof GAP_BEHAVIOR_IDS)[number]) => {
    if (!phaseData) return
    const set = new Set(phaseData.gap_behaviors)
    if (set.has(id)) set.delete(id)
    else set.add(id)
    patchPhase({ gap_behaviors: [...set] })
  }

  if (loading || !phaseData || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-900 via-slate-950 to-black">
        <Loader2 className="h-8 w-8 animate-spin text-rose-400" />
      </div>
    )
  }

  const stepIndex = DS_STEPS.indexOf(step)

  return (
    <div className="demon-slayer-module min-h-screen bg-gradient-to-b from-slate-900 via-slate-950 to-black text-slate-100">
      <div className="mx-auto max-w-4xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/modules"
            className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Stacks
          </Link>
          <span className="text-xs text-slate-500">
            {saving ? 'Saving…' : 'Saved to your stack'}
          </span>
        </div>

        <header className="mb-8">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-rose-950/80 px-3 py-1 text-xs font-medium text-rose-200 ring-1 ring-rose-800">
            <Sword className="h-3.5 w-3.5" />
            Demon Slayer
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">
            {STEP_META[step].title}
          </h1>
          <p className="mt-2 max-w-2xl text-slate-400">{STEP_META[step].hint}</p>
          {context?.eligibility_reason && step === 'welcome' && (
            <p className="mt-3 rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm text-slate-300">
              {context.eligibility_reason}
            </p>
          )}
        </header>

        <ol className="mb-8 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {DS_STEPS.map((id, index) => (
            <li key={id}>
              <div
                className={`rounded-lg border px-2 py-2 text-center text-[10px] sm:text-xs ${
                  id === step
                    ? 'border-rose-500 bg-rose-950/50 text-rose-100'
                    : index < stepIndex
                      ? 'border-slate-600 text-slate-400'
                      : 'border-slate-800 text-slate-600'
                }`}
              >
                {STEP_META[id].label}
              </div>
            </li>
          ))}
        </ol>

        {error && (
          <div className="mb-4 rounded-lg border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-200">
            {error}
          </div>
        )}

        <section className="mb-8 rounded-xl border border-slate-700 bg-slate-900/50 p-5">
          {step === 'welcome' && context && (
            <div className="space-y-4">
              <p className="text-sm text-slate-300">
                Before we fix anything, here is evidence you already showed up for your life in
                LifeStacks:
              </p>
              <ul className="grid gap-2 sm:grid-cols-2">
                <li className="rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                  <span className="text-slate-500">Peak week</span>
                  <span className="mt-1 block font-medium text-white">
                    {context.points_peak_week} points
                  </span>
                </li>
                <li className="rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                  <span className="text-slate-500">This vs last week</span>
                  <span className="mt-1 block font-medium text-white">
                    {context.points_this_week} vs {context.points_last_week} (
                    {context.week_delta >= 0 ? '+' : ''}
                    {context.week_delta})
                  </span>
                </li>
              </ul>
              {context.great_day_habits.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Habits on your strongest days
                  </h3>
                  <ul className="mt-2 list-disc pl-5 text-sm text-slate-300">
                    {context.great_day_habits.map((h) => (
                      <li key={h.title}>{h.title}</li>
                    ))}
                  </ul>
                </div>
              )}
              {context.recent_wins.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Recent completions
                  </h3>
                  <ul className="mt-2 space-y-1 text-sm text-slate-300">
                    {context.recent_wins.slice(0, 4).map((w) => (
                      <li key={w.title}>
                        {w.title}
                        {w.note ? ` (${w.note})` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {context.vision && (
                <blockquote className="border-l-2 border-rose-600 pl-3 text-sm italic text-slate-300">
                  {context.vision}
                </blockquote>
              )}
            </div>
          )}

          {step === 'gap_map' && (
            <div className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2">
                {GAP_BEHAVIOR_IDS.map((id) => (
                  <label
                    key={id}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
                      phaseData.gap_behaviors.includes(id)
                        ? 'border-rose-600 bg-rose-950/30'
                        : 'border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={phaseData.gap_behaviors.includes(id)}
                      onChange={() => toggleGap(id)}
                    />
                    {GAP_LABELS[id]}
                  </label>
                ))}
              </div>
              <label className="block text-sm">
                <span className="text-slate-400">Anything else about the gap?</span>
                <textarea
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-white"
                  rows={3}
                  value={phaseData.gap_notes}
                  onChange={(e) => patchPhase({ gap_notes: e.target.value })}
                />
              </label>
            </div>
          )}

          {step === 'trigger_chain' && (
            <div className="grid gap-4 sm:grid-cols-2">
              {(
                [
                  ['trigger_event', 'What happened or what were you dreading?'],
                  ['trigger_emotion', 'What emotion showed up?'],
                  ['replacement_behavior', 'What did you do instead of your habits?'],
                  ['short_term_relief', 'What did that buy you for 20 minutes?'],
                  ['long_term_cost', 'What did it cost by day 3?'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="block text-sm sm:col-span-2">
                  <span className="text-slate-400">{label}</span>
                  <textarea
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-white"
                    rows={2}
                    value={phaseData[key]}
                    onChange={(e) => patchPhase({ [key]: e.target.value })}
                  />
                </label>
              ))}
            </div>
          )}

          {step === 'sabotage_decode' && (
            <div className="space-y-4">
              <label className="block text-sm">
                <span className="text-slate-400">
                  The behavior was trying to protect me from the fear of…
                </span>
                <textarea
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-white"
                  rows={2}
                  value={phaseData.protected_fear}
                  onChange={(e) => patchPhase({ protected_fear: e.target.value })}
                />
              </label>
              <label className="block text-sm">
                <span className="text-slate-400">Insight in your own words (optional)</span>
                <textarea
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-white"
                  rows={2}
                  value={phaseData.sabotage_insight}
                  onChange={(e) => patchPhase({ sabotage_insight: e.target.value })}
                />
              </label>
            </div>
          )}

          {step === 'vision_recall' && (
            <div className="space-y-4">
              {context?.vision && (
                <p className="text-sm text-slate-400">
                  Your saved vision: <span className="text-slate-200">{context.vision}</span>
                </p>
              )}
              <label className="block text-sm">
                <span className="text-slate-400">
                  Write or refresh one sentence: the life I am building toward is…
                </span>
                <textarea
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-white"
                  rows={3}
                  value={phaseData.vision_refreshed || context?.vision || ''}
                  onChange={(e) => patchPhase({ vision_refreshed: e.target.value })}
                />
              </label>
              {!context?.vision?.trim() && (
                <Link
                  href="/modules/dream-catcher"
                  className="inline-flex items-center gap-1 text-sm text-rose-300 hover:text-rose-200"
                >
                  Open Dream Catcher <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          )}

          {step === 'loop_router' && (
            <div className="space-y-3">
              <p className="text-sm text-slate-400">
                Based on your gap map and history, these stacks can go deeper than this session.
              </p>
              {recommendations.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No extra routes right now — move to re-commit.
                </p>
              ) : (
                <ul className="space-y-2">
                  {recommendations.map((rec) => (
                    <li
                      key={`${rec.module_id}-${rec.priority}`}
                      className="rounded-lg border border-slate-700 bg-slate-950/50 p-3"
                    >
                      <div className="font-medium text-white">{rec.title}</div>
                      <p className="mt-1 text-sm text-slate-400">{rec.reason}</p>
                      <Link
                        href={rec.href}
                        className="mt-2 inline-flex items-center gap-1 text-sm text-rose-300 hover:text-rose-200"
                      >
                        Open stack <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {step === 'recommit' && (
            <div className="space-y-4">
              <label className="block text-sm">
                <span className="text-slate-400">One habit that proves who you are becoming</span>
                <select
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-white"
                  value={phaseData.recommit_habit_id || ''}
                  onChange={(e) => {
                    const opt = habits.find((h) => h.id === e.target.value)
                    patchPhase({
                      recommit_habit_id: e.target.value || null,
                      recommit_habit_title: opt?.title || phaseData.recommit_habit_title,
                    })
                  }}
                >
                  <option value="">Select a habit…</option>
                  {habits.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="text-slate-400">
                  One controllable action for today (fears → actions)
                </span>
                <input
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-white"
                  value={phaseData.recommit_action_title}
                  onChange={(e) => patchPhase({ recommit_action_title: e.target.value })}
                  placeholder="e.g. Email coach, 10-min walk, one open task"
                />
              </label>
              {phaseData.protected_fear && (
                <Link
                  href="/modules/fears-to-action"
                  className="inline-flex items-center gap-1 text-sm text-rose-300"
                >
                  Expand fear into ranked actions (Fears to Action){' '}
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          )}

          {step === 'complete' && (
            <div className="space-y-3 text-sm text-slate-300">
              <div className="flex items-center gap-2 text-emerald-400">
                <CheckCircle2 className="h-5 w-5" />
                Session complete
              </div>
              {session.conclusion && <p>{session.conclusion}</p>}
              {session.phase_data.created_task_id && (
                <p className="text-slate-400">A task was added to your dashboard.</p>
              )}
              <Link href="/dashboard" className="inline-flex text-rose-300 hover:text-rose-200">
                Go to dashboard
              </Link>
            </div>
          )}
        </section>

        {step !== 'complete' && (
          <footer className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={stepIndex === 0 || saving}
              onClick={() => void back()}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 disabled:opacity-40"
            >
              Back
            </button>
            {step === 'recommit' ? (
              <button
                type="button"
                disabled={!canAdvance || busy}
                onClick={() => void finish()}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500 disabled:opacity-40"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Shield className="h-4 w-4" />
                )}
                Seal the re-commit
              </button>
            ) : (
              <button
                type="button"
                disabled={!canAdvance || saving}
                onClick={() => void advance()}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500 disabled:opacity-40"
              >
                Continue <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </footer>
        )}
      </div>
    </div>
  )
}
