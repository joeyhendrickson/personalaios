'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Flame,
  History,
  Loader2,
  Plus,
  RefreshCw,
  Target,
  Trash2,
} from 'lucide-react'
import { actionPriorityScore, compareActionsByPriority } from '@/lib/fears-to-action/prioritize'
import {
  FTA_STEPS,
  type FtaAction,
  type FtaActionKind,
  type FtaFear,
  type FtaSession,
  type FtaSessionListItem,
  type FtaStep,
} from '@/lib/fears-to-action/types'

const MODULE_ID = 'fears-to-action'

const STEP_META: Record<FtaStep, { label: string; title: string; hint: string }> = {
  inventory: {
    label: 'Inventory',
    title: 'List the fears you are carrying',
    hint: 'Write them as they are. Severity is a 1–10 read on how much each one is costing you right now.',
  },
  worst: {
    label: 'Worst case',
    title: 'If the fear came true, what is the worst that could happen?',
    hint: 'Stay concrete. Name the issue it could cause, or is already causing.',
  },
  best: {
    label: 'Best case',
    title: 'If the fear is resolved or never happens, what is the best that could happen?',
    hint: 'This is the payoff of facing it — not a fantasy, the real upside.',
  },
  actions: {
    label: 'Actions',
    title: 'What can you control so this fear does not come true?',
    hint: 'Only actions you can take. Strategy, next steps, and things you already do to reduce it.',
  },
  prioritize: {
    label: 'Prioritize',
    title: 'Rank actions by impact',
    hint: 'Negative impact is the cost if the fear lands. Positive impact is the gain if you resolve it.',
  },
  convert: {
    label: 'Place them',
    title: 'Turn ranked actions into LifeStacks work',
    hint: 'Add the ones worth doing as tasks, projects, or fires. See how they sit against your goals.',
  },
  complete: {
    label: 'Close',
    title: 'What the time bought you',
    hint: 'A short account of the inventory, the risks you named, and the work now on the board.',
  },
}

type LifeGoal = { id: string; title: string; goal_type: string }
type LifeProject = { id: string; title: string; category: string | null }

function newId(): string {
  return crypto.randomUUID()
}

function emptyFear(sessionId: string, sortOrder: number): FtaFear {
  return {
    id: newId(),
    session_id: sessionId,
    title: '',
    severity: 5,
    worst_case: '',
    best_case: '',
    existing_coping: '',
    sort_order: sortOrder,
  }
}

function emptyAction(sessionId: string, fear: FtaFear, sortOrder: number): FtaAction {
  return {
    id: newId(),
    fear_id: fear.id,
    session_id: sessionId,
    title: '',
    notes: '',
    kind: 'task',
    negative_impact: fear.severity,
    positive_impact: 5,
    priority_score: actionPriorityScore(fear.severity, 5),
    sort_order: sortOrder,
    aligned_goal_id: null,
    aligned_goal_title: null,
    alignment_type: 'unrelated',
    alignment_note: '',
    existing_project_id: null,
    existing_project_title: null,
    suggested_project_title: null,
    accepted: false,
    created_task_id: null,
    created_project_id: null,
  }
}

function kindLabel(kind: FtaActionKind): string {
  if (kind === 'fire') return 'Fire'
  if (kind === 'project') return 'Project'
  if (kind === 'skip') return 'Leave off the board'
  return 'Task'
}

function alignmentLabel(type: FtaAction['alignment_type']): string {
  if (type === 'aligns') return 'Aligns to a goal'
  if (type === 'gap') return 'Goal gap'
  return 'Not a goal item'
}

function formatSessionDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Unknown date'
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function sessionStatusLabel(item: FtaSessionListItem): string {
  if (item.status === 'complete') {
    return item.minutes_spent ? `Completed · ${item.minutes_spent} min` : 'Completed'
  }
  return `In progress · ${STEP_META[item.status].label}`
}

function PastSessions({
  items,
  currentId,
  opening,
  onOpen,
}: {
  items: FtaSessionListItem[]
  currentId: string | null
  opening: boolean
  onOpen: (id: string) => void
}) {
  return (
    <section className="mb-8 rounded-xl border border-neutral-200 bg-white p-4">
      <h2 className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-neutral-900">
        <History className="h-4 w-4" />
        Past inventories
      </h2>
      <p className="mb-3 text-xs text-neutral-500">
        Earlier sessions stay saved. Open one to review it; starting a new inventory does not erase
        it.
      </p>
      <ul className="space-y-2">
        {items.map((item) => {
          const current = item.id === currentId
          return (
            <li key={item.id}>
              <button
                type="button"
                disabled={current || opening}
                onClick={() => onOpen(item.id)}
                className={`flex w-full items-start justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm ${
                  current
                    ? 'border-amber-700 bg-amber-50 text-amber-950'
                    : 'border-neutral-200 bg-white text-neutral-800 hover:border-amber-400'
                }`}
              >
                <span>
                  <span className="block font-medium">
                    {formatSessionDate(item.completed_at || item.started_at)}
                    {current ? ' · this inventory' : ''}
                  </span>
                  <span className="block text-xs text-neutral-500">
                    {sessionStatusLabel(item)}
                    {item.fears_count
                      ? ` · ${item.fears_count} fear${item.fears_count === 1 ? '' : 's'}`
                      : ''}
                    {item.preview ? ` · ${item.preview}` : ''}
                  </span>
                </span>
                {!current && <span className="shrink-0 text-xs text-amber-900">Open</span>}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function FearsToActionPage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState<'suggest' | 'commit' | 'conclude' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [session, setSession] = useState<FtaSession | null>(null)
  const [fears, setFears] = useState<FtaFear[]>([])
  const [actions, setActions] = useState<FtaAction[]>([])
  const [goals, setGoals] = useState<LifeGoal[]>([])
  const [projects, setProjects] = useState<LifeProject[]>([])
  const [sessions, setSessions] = useState<FtaSessionListItem[]>([])
  const [step, setStep] = useState<FtaStep>('inventory')
  const [fearDraft, setFearDraft] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const saveTimer = useRef<number | null>(null)
  const latestRef = useRef({ session, fears, actions, step })
  latestRef.current = { session, fears, actions, step }

  useEffect(() => {
    void fetch('/api/modules/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ module_id: MODULE_ID }),
    })
  }, [])

  const applyPayload = useCallback(
    (data: {
      session: FtaSession | null
      fears?: FtaFear[]
      actions?: FtaAction[]
      goals?: LifeGoal[]
      projects?: LifeProject[]
      sessions?: FtaSessionListItem[]
    }) => {
      if (data.session) {
        setSession(data.session)
        setStep(data.session.status)
      }
      if (data.fears) setFears(data.fears)
      if (data.actions) setActions(data.actions)
      if (data.goals) setGoals(data.goals)
      if (data.projects) setProjects(data.projects)
      if (data.sessions) setSessions(data.sessions)
    },
    []
  )

  const persist = useCallback(
    async (nextStatus?: FtaStep) => {
      const current = latestRef.current
      if (!current.session) return null
      setSaving(true)
      setError(null)
      try {
        const res = await fetch('/api/modules/fears-to-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: current.session.id,
            status: nextStatus ?? current.step,
            fears: current.fears
              .filter((fear) => fear.title.trim())
              .map((fear, index) => ({ ...fear, sort_order: index })),
            actions: current.actions
              .filter((action) => action.title.trim())
              .map((action, index) => ({
                ...action,
                sort_order: index,
                priority_score: actionPriorityScore(action.negative_impact, action.positive_impact),
              })),
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Could not save')
        applyPayload(data)
        return data as { session: FtaSession; fears: FtaFear[]; actions: FtaAction[] }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not save')
        return null
      } finally {
        setSaving(false)
      }
    },
    [applyPayload]
  )

  const scheduleSave = useCallback(() => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      void persist()
    }, 700)
  }, [persist])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/modules/fears-to-action')
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Failed to load')
        if (cancelled) return
        if (data.session) {
          applyPayload(data)
        } else {
          const created = await fetch('/api/modules/fears-to-action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ startNew: true }),
          })
          const createdData = await created.json()
          if (!created.ok) throw new Error(createdData.error || 'Failed to start')
          applyPayload(createdData)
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
  }, [applyPayload])

  const usableFears = useMemo(() => fears.filter((fear) => fear.title.trim()), [fears])
  const usableActions = useMemo(
    () =>
      actions
        .filter((action) => action.title.trim())
        .map((action) => ({
          ...action,
          priority_score: actionPriorityScore(action.negative_impact, action.positive_impact),
        }))
        .sort(compareActionsByPriority),
    [actions]
  )
  const fearById = useMemo(() => new Map(fears.map((fear) => [fear.id, fear])), [fears])

  const addFear = () => {
    const title = fearDraft.trim()
    if (!title || !session) return
    if (fears.some((fear) => fear.title.trim().toLowerCase() === title.toLowerCase())) {
      setFearDraft('')
      return
    }
    setFears((prev) => [...prev, { ...emptyFear(session.id, prev.length), title }])
    setFearDraft('')
    scheduleSave()
  }

  const updateFear = (id: string, patch: Partial<FtaFear>) => {
    setFears((prev) => prev.map((fear) => (fear.id === id ? { ...fear, ...patch } : fear)))
    scheduleSave()
  }

  const removeFear = (id: string) => {
    setFears((prev) => prev.filter((fear) => fear.id !== id))
    setActions((prev) => prev.filter((action) => action.fear_id !== id))
    scheduleSave()
  }

  const addAction = (fear: FtaFear) => {
    if (!session) return
    setActions((prev) => [...prev, emptyAction(session.id, fear, prev.length)])
  }

  const updateAction = (id: string, patch: Partial<FtaAction>) => {
    setActions((prev) =>
      prev.map((action) => {
        if (action.id !== id) return action
        const next = { ...action, ...patch }
        next.priority_score = actionPriorityScore(next.negative_impact, next.positive_impact)
        return next
      })
    )
    scheduleSave()
  }

  const removeAction = (id: string) => {
    setActions((prev) => prev.filter((action) => action.id !== id))
    setSelectedIds((prev) => {
      const next = new Set(prev)
      next.delete(id)
      return next
    })
    scheduleSave()
  }

  const goTo = async (next: FtaStep) => {
    const saved = await persist(next)
    if (!saved) return
    setStep(next)
    if (next === 'convert') {
      await runSuggest()
    }
  }

  const runSuggest = async () => {
    if (!session) return
    setBusy('suggest')
    setError(null)
    try {
      await persist('convert')
      const res = await fetch('/api/modules/fears-to-action/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: session.id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not place actions')
      applyPayload(data)
      const preselected = new Set<string>()
      for (const action of data.actions as FtaAction[]) {
        if (action.kind !== 'skip' && !action.accepted) preselected.add(action.id)
      }
      setSelectedIds(preselected)
      setStep('convert')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place actions')
    } finally {
      setBusy(null)
    }
  }

  const runCommit = async () => {
    if (!session || selectedIds.size === 0) return
    setBusy('commit')
    setError(null)
    try {
      await persist('convert')
      const res = await fetch('/api/modules/fears-to-action/commit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: session.id, actionIds: [...selectedIds] }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not add items')
      applyPayload(data)
      setSelectedIds(new Set())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add items')
    } finally {
      setBusy(null)
    }
  }

  const runConclude = async () => {
    if (!session) return
    setBusy('conclude')
    setError(null)
    try {
      await persist('convert')
      const res = await fetch('/api/modules/fears-to-action/conclude', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: session.id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not finish')
      applyPayload(data)
      setStep('complete')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not finish')
    } finally {
      setBusy(null)
    }
  }

  const startNew = async () => {
    setBusy('conclude')
    setError(null)
    try {
      const res = await fetch('/api/modules/fears-to-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startNew: true }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not start again')
      setFears([])
      setActions([])
      setSelectedIds(new Set())
      applyPayload(data)
      setStep('inventory')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start again')
    } finally {
      setBusy(null)
    }
  }

  const openSession = async (sessionId: string) => {
    if (session?.id === sessionId) return
    setBusy('conclude')
    setError(null)
    try {
      if (session && session.status !== 'complete') {
        await persist()
      }
      const res = await fetch(
        `/api/modules/fears-to-action?sessionId=${encodeURIComponent(sessionId)}`
      )
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not open that inventory')
      setSelectedIds(new Set())
      applyPayload(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that inventory')
    } finally {
      setBusy(null)
    }
  }

  const otherSessions = sessions.filter((item) => item.id !== session?.id)

  const stepIndex = FTA_STEPS.indexOf(step)
  const canAdvance =
    step === 'inventory'
      ? usableFears.length > 0
      : step === 'actions'
        ? usableActions.length > 0
        : true

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[hsl(var(--brand-gold-50))] via-white to-neutral-50">
        <Loader2 className="h-8 w-8 animate-spin text-amber-700" />
      </div>
    )
  }

  return (
    <div className="fears-to-action-module min-h-screen bg-gradient-to-b from-[hsl(var(--brand-gold-50))] via-white to-neutral-50">
      <div className="mx-auto max-w-4xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/modules"
            className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Stacks
          </Link>
          <span className="text-xs text-neutral-500">
            {saving ? 'Saving…' : 'Saved to your stack'}
          </span>
        </div>

        <header className="mb-8">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-900">
            <Flame className="h-3.5 w-3.5" />
            Fears to Action Method
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-neutral-900">
            {STEP_META[step].title}
          </h1>
          <p className="mt-2 max-w-2xl text-neutral-600">{STEP_META[step].hint}</p>
        </header>

        {otherSessions.length > 0 && step !== 'complete' && (
          <PastSessions
            items={sessions}
            currentId={session?.id ?? null}
            opening={busy === 'conclude'}
            onOpen={(id) => void openSession(id)}
          />
        )}

        <ol className="mb-8 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {FTA_STEPS.map((id, index) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => {
                  if (session?.status === 'complete') return
                  if (index <= stepIndex) void goTo(id)
                }}
                className={`w-full rounded-lg border px-2 py-2 text-left text-xs ${
                  id === step
                    ? 'border-amber-700 bg-amber-50 text-amber-950'
                    : index < stepIndex
                      ? 'border-neutral-200 bg-white text-neutral-700'
                      : 'border-transparent bg-neutral-100 text-neutral-400'
                }`}
              >
                <span className="block font-medium">
                  {index + 1}. {STEP_META[id].label}
                </span>
              </button>
            </li>
          ))}
        </ol>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {step === 'inventory' && (
          <section className="space-y-4">
            <div className="flex gap-2">
              <input
                value={fearDraft}
                onChange={(e) => setFearDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addFear()
                  }
                }}
                placeholder="Name a fear…"
                className="flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={addFear}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-800 px-3 py-2 text-sm text-white"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>
            {usableFears.length === 0 && (
              <p className="text-sm text-neutral-500">
                Start with the ones that keep showing up — work, money, people, health, or the next
                season of your life.
              </p>
            )}
            <ul className="space-y-3">
              {fears.map((fear) => (
                <li key={fear.id} className="rounded-xl border border-neutral-200 bg-white p-4">
                  <div className="flex items-start gap-3">
                    <input
                      value={fear.title}
                      onChange={(e) => updateFear(fear.id, { title: e.target.value })}
                      className="flex-1 border-0 bg-transparent text-sm font-medium text-neutral-900 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => removeFear(fear.id)}
                      className="text-neutral-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <label className="mt-3 block text-xs text-neutral-500">
                    Severity {fear.severity}/10
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={fear.severity}
                      onChange={(e) => updateFear(fear.id, { severity: Number(e.target.value) })}
                      className="mt-1 w-full"
                    />
                  </label>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(step === 'worst' || step === 'best') && (
          <section className="space-y-4">
            {usableFears.map((fear) => (
              <article key={fear.id} className="rounded-xl border border-neutral-200 bg-white p-4">
                <h2 className="text-sm font-semibold text-neutral-900">{fear.title}</h2>
                <p className="mb-2 text-xs text-neutral-500">Severity {fear.severity}/10</p>
                <textarea
                  value={step === 'worst' ? fear.worst_case : fear.best_case}
                  onChange={(e) =>
                    updateFear(
                      fear.id,
                      step === 'worst'
                        ? { worst_case: e.target.value }
                        : { best_case: e.target.value }
                    )
                  }
                  rows={4}
                  placeholder={
                    step === 'worst'
                      ? 'The worst realistic outcome…'
                      : 'The best realistic outcome…'
                  }
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
                />
              </article>
            ))}
          </section>
        )}

        {step === 'actions' && (
          <section className="space-y-4">
            {usableFears.map((fear) => {
              const fearActions = actions.filter((action) => action.fear_id === fear.id)
              return (
                <article
                  key={fear.id}
                  className="rounded-xl border border-neutral-200 bg-white p-4"
                >
                  <h2 className="text-sm font-semibold text-neutral-900">{fear.title}</h2>
                  {fear.worst_case && (
                    <p className="mt-1 text-xs text-neutral-500">Worst case: {fear.worst_case}</p>
                  )}
                  <label className="mt-3 block text-xs text-neutral-500">
                    What you already do to reduce it
                    <input
                      value={fear.existing_coping}
                      onChange={(e) => updateFear(fear.id, { existing_coping: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-800"
                    />
                  </label>
                  <ul className="mt-3 space-y-2">
                    {fearActions.map((action) => (
                      <li key={action.id} className="flex gap-2">
                        <input
                          value={action.title}
                          onChange={(e) => updateAction(action.id, { title: e.target.value })}
                          placeholder="An action you can control…"
                          className="flex-1 rounded-lg border border-neutral-300 px-3 py-2 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => removeAction(action.id)}
                          className="text-neutral-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => addAction(fear)}
                    className="mt-3 inline-flex items-center gap-1 text-sm text-amber-900"
                  >
                    <Plus className="h-4 w-4" />
                    Add a controllable action
                  </button>
                </article>
              )
            })}
          </section>
        )}

        {step === 'prioritize' && (
          <section className="space-y-3">
            {usableActions.length === 0 && (
              <p className="text-sm text-neutral-500">Add actions first so they can be ranked.</p>
            )}
            {usableActions.map((action, index) => {
              const fear = fearById.get(action.fear_id)
              return (
                <article
                  key={action.id}
                  className="rounded-xl border border-neutral-200 bg-white p-4"
                >
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-amber-800">
                        #{index + 1} · score {action.priority_score}
                      </p>
                      <h2 className="text-sm font-semibold text-neutral-900">{action.title}</h2>
                      <p className="text-xs text-neutral-500">{fear?.title}</p>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-xs text-neutral-500">
                      Negative impact of the fear {action.negative_impact}/10
                      <input
                        type="range"
                        min={1}
                        max={10}
                        value={action.negative_impact}
                        onChange={(e) =>
                          updateAction(action.id, { negative_impact: Number(e.target.value) })
                        }
                        className="mt-1 w-full"
                      />
                    </label>
                    <label className="text-xs text-neutral-500">
                      Positive impact if resolved {action.positive_impact}/10
                      <input
                        type="range"
                        min={1}
                        max={10}
                        value={action.positive_impact}
                        onChange={(e) =>
                          updateAction(action.id, { positive_impact: Number(e.target.value) })
                        }
                        className="mt-1 w-full"
                      />
                    </label>
                  </div>
                </article>
              )
            })}
          </section>
        )}

        {step === 'convert' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-neutral-600">
                {goals.length} active goal{goals.length === 1 ? '' : 's'} · {projects.length} open
                project{projects.length === 1 ? '' : 's'}
              </p>
              <button
                type="button"
                onClick={() => void runSuggest()}
                disabled={busy === 'suggest'}
                className="inline-flex items-center gap-1 text-sm text-amber-900"
              >
                {busy === 'suggest' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Refresh suggestions
              </button>
            </div>
            {busy === 'suggest' && usableActions.length > 0 && (
              <p className="text-sm text-neutral-500">
                Placing your actions against current goals and projects…
              </p>
            )}
            {usableActions.map((action) => {
              const fear = fearById.get(action.fear_id)
              const placed = Boolean(action.created_task_id || action.created_project_id)
              return (
                <article
                  key={action.id}
                  className="rounded-xl border border-neutral-200 bg-white p-4"
                >
                  <label className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(action.id)}
                      disabled={placed || action.kind === 'skip'}
                      onChange={() => {
                        setSelectedIds((prev) => {
                          const next = new Set(prev)
                          if (next.has(action.id)) next.delete(action.id)
                          else next.add(action.id)
                          return next
                        })
                      }}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <h2 className="text-sm font-semibold text-neutral-900">{action.title}</h2>
                      <p className="text-xs text-neutral-500">{fear?.title}</p>
                    </div>
                    {placed && (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        On the board
                      </span>
                    )}
                  </label>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="text-xs text-neutral-500">
                      Place as
                      <select
                        value={action.kind}
                        onChange={(e) =>
                          updateAction(action.id, { kind: e.target.value as FtaActionKind })
                        }
                        className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-800"
                      >
                        <option value="task">Task</option>
                        <option value="project">New or matched project</option>
                        <option value="fire">Fire (emergency item)</option>
                        <option value="skip">Leave off the board</option>
                      </select>
                    </label>
                    <label className="text-xs text-neutral-500">
                      Existing project
                      <select
                        value={action.existing_project_id ?? ''}
                        onChange={(e) => {
                          const project = projects.find((item) => item.id === e.target.value)
                          updateAction(action.id, {
                            existing_project_id: project?.id ?? null,
                            existing_project_title: project?.title ?? null,
                          })
                        }}
                        className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-800"
                      >
                        <option value="">
                          None — {action.suggested_project_title || 'create if needed'}
                        </option>
                        {projects.map((project) => (
                          <option key={project.id} value={project.id}>
                            {project.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <p className="mt-3 text-sm text-neutral-700">
                    <Target className="mr-1 inline h-3.5 w-3.5" />
                    {alignmentLabel(action.alignment_type)}
                    {action.aligned_goal_title ? ` · ${action.aligned_goal_title}` : ''}
                  </p>
                  {action.alignment_note && (
                    <p className="mt-1 text-sm text-neutral-600">{action.alignment_note}</p>
                  )}
                </article>
              )
            })}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void runCommit()}
                disabled={busy !== null || selectedIds.size === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-800 px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                {busy === 'commit' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Add selected to LifeStacks
              </button>
              <button
                type="button"
                onClick={() => void runConclude()}
                disabled={busy !== null}
                className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 px-4 py-2 text-sm text-neutral-800"
              >
                {busy === 'conclude' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Finish the exercise
              </button>
            </div>
          </section>
        )}

        {step === 'complete' && session && (
          <section className="space-y-6">
            <article className="rounded-xl border border-amber-200 bg-white p-6">
              <p className="whitespace-pre-wrap text-sm leading-6 text-neutral-800">
                {session.conclusion ||
                  'The exercise is saved. Your fears and ranked actions stay in this stack for the Advisor.'}
              </p>
            </article>
            {session.value_summary && (
              <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div className="rounded-lg bg-white p-3">
                  <dt className="text-neutral-500">Minutes</dt>
                  <dd className="text-lg font-semibold">{session.value_summary.minutes_spent}</dd>
                </div>
                <div className="rounded-lg bg-white p-3">
                  <dt className="text-neutral-500">Fears / actions</dt>
                  <dd className="text-lg font-semibold">
                    {session.value_summary.fears_count} / {session.value_summary.actions_count}
                  </dd>
                </div>
                <div className="rounded-lg bg-white p-3">
                  <dt className="text-neutral-500">Placed</dt>
                  <dd className="text-lg font-semibold">
                    {session.value_summary.tasks_added +
                      session.value_summary.projects_created +
                      session.value_summary.fires_added}
                  </dd>
                </div>
                <div className="rounded-lg bg-white p-3">
                  <dt className="text-neutral-500">Goal gaps</dt>
                  <dd className="text-lg font-semibold">{session.value_summary.gap_count}</dd>
                </div>
              </dl>
            )}
            <ul className="space-y-2">
              {usableActions.slice(0, 8).map((action) => (
                <li
                  key={action.id}
                  className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
                >
                  <span className="font-medium">{action.title}</span>
                  <span className="ml-2 text-neutral-500">
                    {kindLabel(action.kind)}
                    {action.accepted ? ' · added' : ''}
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => void startNew()}
              className="rounded-lg bg-amber-800 px-4 py-2 text-sm text-white"
            >
              Start a new inventory
            </button>
            {sessions.length > 0 && (
              <PastSessions
                items={sessions}
                currentId={session?.id ?? null}
                opening={busy === 'conclude'}
                onOpen={(id) => void openSession(id)}
              />
            )}
          </section>
        )}

        {step !== 'complete' && step !== 'convert' && (
          <div className="mt-8 flex justify-between">
            <button
              type="button"
              disabled={stepIndex === 0}
              onClick={() => void goTo(FTA_STEPS[stepIndex - 1])}
              className="inline-flex items-center gap-1 text-sm text-neutral-600 disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <button
              type="button"
              disabled={!canAdvance || busy !== null}
              onClick={() => void goTo(FTA_STEPS[stepIndex + 1])}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-800 px-4 py-2 text-sm text-white disabled:opacity-50"
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
