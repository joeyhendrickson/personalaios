'use client'

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type SyntheticEvent,
} from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Coins,
  Download,
  History,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Target,
  TrendingUp,
  X,
} from 'lucide-react'
import {
  RS_STEPS,
  RS_SCENARIOS,
  type RsDetailedPlan,
  type RsRoadmap,
  type RsSession,
  type RsSessionListItem,
  type RsStep,
  type RsLifeContext,
  type RsStream,
  type RsStreamActionPlan,
  type RsStreamKind,
  type RsScenario,
  type RsExercisePayload,
} from '@/lib/revenue-streamer/types'
import { computeStreamScores } from '@/lib/revenue-streamer/scoring'
import { buildRevenueRoadmap, ROADMAP_SCENARIOS } from '@/lib/revenue-streamer/roadmap'

const MODULE_ID = 'revenue-streamer'

const EMPTY_LIFE_CONTEXT: RsLifeContext = {
  goals: [],
  projects: [],
  skills: [],
  strengths: [],
  profile_snippet: '',
}

type StreamEditablePatch = Partial<
  Pick<
    RsStream,
    | 'title'
    | 'description'
    | 'estimated_monthly_revenue_usd'
    | 'kind'
    | 'estimated_months'
    | 'difficulty'
    | 'probability'
    | 'value_score'
  >
>

function clampStreamMetric(n: number): number {
  return Math.min(10, Math.max(1, Math.round(n)))
}

function monthlyInputValue(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return ''
  return String(Math.round(n))
}

function parseMonthlyInput(raw: string): number | null {
  const cleaned = raw.replace(/[$,\s]/g, '')
  if (!cleaned) return null
  const n = Number(cleaned)
  return Number.isFinite(n) && n >= 0 ? n : null
}

function StreamEditableDetails({
  stream,
  onCommit,
  onMonthlyDraftChange,
  compact,
  showDescription = !compact,
}: {
  stream: RsStream
  onCommit: (patch: StreamEditablePatch) => void
  onMonthlyDraftChange?: (raw: string) => void
  compact?: boolean
  showDescription?: boolean
}) {
  const [title, setTitle] = useState(stream.title)
  const [description, setDescription] = useState(stream.description)
  const [monthly, setMonthly] = useState(monthlyInputValue(stream.estimated_monthly_revenue_usd))
  const [kind, setKind] = useState<RsStreamKind>(stream.kind)
  const [monthsToRevenue, setMonthsToRevenue] = useState(
    stream.estimated_months != null ? String(stream.estimated_months) : ''
  )

  useEffect(() => {
    setTitle(stream.title)
    setDescription(stream.description)
    setMonthly(monthlyInputValue(stream.estimated_monthly_revenue_usd))
    setKind(stream.kind)
    setMonthsToRevenue(stream.estimated_months != null ? String(stream.estimated_months) : '')
  }, [
    stream.id,
    stream.title,
    stream.description,
    stream.estimated_monthly_revenue_usd,
    stream.kind,
    stream.estimated_months,
  ])

  const stopBubble = (e: SyntheticEvent) => {
    e.stopPropagation()
  }

  const commitTitle = () => {
    const t = title.trim()
    if (t && t !== stream.title) onCommit({ title: t })
    else if (!t) setTitle(stream.title)
  }

  const commitDescription = () => {
    if (description !== stream.description) onCommit({ description })
  }

  const commitMonthly = () => {
    const parsed = parseMonthlyInput(monthly)
    const prev = stream.estimated_monthly_revenue_usd
    if (parsed === prev) return
    if (parsed === null && (prev == null || prev === 0) && monthly.trim() === '') return
    if (parsed === null && monthly.trim() === '') {
      onCommit({ estimated_monthly_revenue_usd: null })
      return
    }
    if (parsed != null) {
      onCommit({ estimated_monthly_revenue_usd: parsed })
      onMonthlyDraftChange?.('')
    } else setMonthly(monthlyInputValue(prev))
  }

  const commitKind = () => {
    if (kind !== stream.kind) onCommit({ kind })
  }

  const commitMonthsToRevenue = () => {
    const raw = monthsToRevenue.trim()
    if (!raw) {
      if (stream.estimated_months != null) onCommit({ estimated_months: null })
      return
    }
    const n = Number(raw)
    if (!Number.isFinite(n) || n < 0 || n > 120) {
      setMonthsToRevenue(stream.estimated_months != null ? String(stream.estimated_months) : '')
      return
    }
    const rounded = Math.round(n)
    if (rounded !== stream.estimated_months) onCommit({ estimated_months: rounded })
  }

  return (
    <div className={`space-y-2 ${compact ? '' : 'mt-1'}`} onClick={stopBubble}>
      <label className="block text-xs text-gray-500">
        Stream title
        <input
          type="text"
          className={`mt-0.5 w-full border border-gray-200 rounded-lg px-3 py-2 text-gray-900 bg-white focus:ring-2 focus:ring-sky-500/30 focus:border-sky-400 ${
            compact ? 'text-sm font-medium' : 'text-sm font-semibold'
          }`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commitTitle}
          maxLength={400}
        />
      </label>
      {showDescription && (
        <label className="block text-xs text-gray-500">
          Description
          <textarea
            className="mt-0.5 w-full min-h-[72px] border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-700 bg-white focus:ring-2 focus:ring-sky-500/30 focus:border-sky-400"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={commitDescription}
            maxLength={3000}
          />
        </label>
      )}
      <label className="block text-xs text-gray-500 sm:inline-block sm:w-auto">
        Est. monthly revenue (USD)
        <input
          type="text"
          inputMode="decimal"
          className="mt-0.5 block w-full sm:w-36 border border-gray-200 rounded-lg px-3 py-1.5 text-sm tabular-nums bg-white focus:ring-2 focus:ring-sky-500/30 focus:border-sky-400"
          placeholder="e.g. 8000"
          value={monthly}
          onChange={(e) => {
            const raw = e.target.value
            setMonthly(raw)
            onMonthlyDraftChange?.(raw)
          }}
          onBlur={commitMonthly}
        />
      </label>
      {!compact && (
        <div className="grid sm:grid-cols-2 gap-2">
          <label className="block text-xs text-gray-500">
            Type
            <select
              className="mt-0.5 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
              value={kind}
              onChange={(e) => setKind(e.target.value as RsStreamKind)}
              onBlur={commitKind}
            >
              <option value="service">Service</option>
              <option value="product">Product</option>
              <option value="existing">Existing income</option>
            </select>
          </label>
          <label className="block text-xs text-gray-500">
            Months to revenue
            <input
              type="number"
              min={0}
              max={120}
              className="mt-0.5 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
              placeholder="e.g. 3"
              value={monthsToRevenue}
              onChange={(e) => setMonthsToRevenue(e.target.value)}
              onBlur={commitMonthsToRevenue}
            />
          </label>
        </div>
      )}
    </div>
  )
}
const SESSION_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const STEP_META: Record<RsStep, { label: string; title: string; hint: string }> = {
  write: {
    label: 'Write',
    title: 'Stream every way you could make money',
    hint: 'Do not edit. Dump skills, side ideas, clients, products, gig work, assets, and half-formed thoughts.',
  },
  streams: {
    label: 'Streams',
    title: 'Revenue streams (prioritized)',
    hint: 'Add streams manually or from Analyze. Edit value, likelihood, and difficulty (1–10). Open a stream for its action plan.',
  },
  goals: {
    label: 'Goals',
    title: 'Revenue goal & roadmap',
    hint: 'Set a dollar target and timeframe. The AI schedules streams on a Gantt-style timeline.',
  },
  plan: {
    label: 'Plan',
    title: 'Detailed plan & dashboard',
    hint: 'Choose streams to include, generate actions, export PDF, and add to your dashboard.',
  },
  complete: {
    label: 'Done',
    title: 'Your revenue plan is on the board',
    hint: 'Projects, tasks, and optional goals were added without overwriting existing dashboard data.',
  },
}

function formatMoney(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return `$${Math.round(n).toLocaleString()}`
}

function formatProjection(n: number | undefined): string {
  return n === undefined ? '—' : `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

function streamMonthlyUsd(s: RsStream): number {
  const n = s.estimated_monthly_revenue_usd
  return n != null && Number.isFinite(n) ? Math.max(0, n) : 0
}

function streamPriorityRank(s: RsStream): number {
  return s.value_score * s.probability - s.difficulty * 0.55
}

function sumMonthlyForStreams(list: RsStream[]): number {
  return list.reduce((acc, s) => acc + streamMonthlyUsd(s), 0)
}

function streamsWithMonthlyDrafts(
  streams: RsStream[],
  monthlyDraftById: Record<string, string>
): RsStream[] {
  if (Object.keys(monthlyDraftById).length === 0) return streams
  return streams.map((s) => {
    const draft = monthlyDraftById[s.id]
    if (draft === undefined || draft === '') return s
    const parsed = parseMonthlyInput(draft)
    if (parsed == null) return s
    if (parsed === s.estimated_monthly_revenue_usd) return s
    return { ...s, estimated_monthly_revenue_usd: parsed }
  })
}

function StreamRevenueTotals({
  streams,
  monthlyDraftById,
}: {
  streams: RsStream[]
  monthlyDraftById?: Record<string, string>
}) {
  const summary = useMemo(() => {
    const withDrafts = streamsWithMonthlyDrafts(streams, monthlyDraftById ?? {})
    const ranked = [...withDrafts].sort((a, b) => streamPriorityRank(b) - streamPriorityRank(a))
    const top5List = ranked.slice(0, 5)
    const top10List = ranked.slice(0, 10)
    return {
      totalAll: sumMonthlyForStreams(withDrafts),
      top5: sumMonthlyForStreams(top5List),
      top10: sumMonthlyForStreams(top10List),
      count: streams.length,
      top5Count: top5List.length,
      top10Count: top10List.length,
    }
  }, [streams, monthlyDraftById])

  if (summary.count === 0) return null

  return (
    <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-4 space-y-3">
      <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
        <Coins className="h-4 w-4 text-amber-600" aria-hidden />
        Estimated monthly revenue potential
      </h3>
      <dl className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg bg-white/90 border border-amber-100 px-3 py-2">
          <dt className="text-xs text-gray-500">All streams ({summary.count})</dt>
          <dd className="text-lg font-semibold text-gray-900 tabular-nums">
            {formatMoney(summary.totalAll)}
            <span className="text-sm font-normal text-gray-500">/mo</span>
          </dd>
        </div>
        <div className="rounded-lg bg-white/90 border border-sky-100 px-3 py-2 ring-1 ring-sky-100">
          <dt className="text-xs text-gray-500">
            Top {summary.top5Count} priority
            {summary.top5Count < 5 ? ` (of ${summary.count})` : ''}
          </dt>
          <dd className="text-lg font-semibold text-sky-900 tabular-nums">
            {formatMoney(summary.top5)}
            <span className="text-sm font-normal text-gray-500">/mo</span>
          </dd>
        </div>
        <div className="rounded-lg bg-white/90 border border-emerald-100 px-3 py-2">
          <dt className="text-xs text-gray-500">
            Top {summary.top10Count} priority
            {summary.top10Count < 10 ? ` (of ${summary.count})` : ''}
          </dt>
          <dd className="text-lg font-semibold text-emerald-900 tabular-nums">
            {formatMoney(summary.top10)}
            <span className="text-sm font-normal text-gray-500">/mo</span>
          </dd>
        </div>
      </dl>
      <p className="text-xs text-gray-500 leading-relaxed">
        Priority uses the same ranking as this list (value × likelihood − difficulty). Totals sum
        each stream&apos;s max monthly estimate if executed at full capacity; branches are counted
        separately from their parent stream.
      </p>
    </div>
  )
}

function RadialMetric({
  label,
  value,
  max = 10,
  tone = 'sky',
}: {
  label: string
  value: number
  max?: number
  tone?: 'sky' | 'emerald' | 'amber' | 'rose'
}) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100))
  const colors = {
    sky: { stroke: '#0ea5e9', bg: '#e0f2fe' },
    emerald: { stroke: '#10b981', bg: '#d1fae5' },
    amber: { stroke: '#f59e0b', bg: '#fef3c7' },
    rose: { stroke: '#f43f5e', bg: '#ffe4e6' },
  }[tone]
  const r = 28
  const c = 2 * Math.PI * r
  const offset = c - (pct / 100) * c

  return (
    <div className="flex flex-col items-center gap-1">
      <svg width="72" height="72" viewBox="0 0 72 72" className="-rotate-90">
        <circle cx="36" cy="36" r={r} fill="none" stroke={colors.bg} strokeWidth="8" />
        <circle
          cx="36"
          cy="36"
          r={r}
          fill="none"
          stroke={colors.stroke}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="text-sm font-semibold text-gray-900 -mt-14 rotate-0">{value}</span>
      <span className="text-xs text-gray-500 text-center mt-10">{label}</span>
    </div>
  )
}

function EditableStreamMetrics({
  value_score,
  probability,
  difficulty,
  onCommit,
  compact,
}: {
  value_score: number
  probability: number
  difficulty: number
  onCommit: (patch: StreamEditablePatch) => void
  compact?: boolean
}) {
  const commitMetric = (field: 'value_score' | 'probability' | 'difficulty', raw: string) => {
    const n = Number(raw)
    if (!Number.isFinite(n)) return
    const next = clampStreamMetric(n)
    const current =
      field === 'value_score' ? value_score : field === 'probability' ? probability : difficulty
    if (next !== current) onCommit({ [field]: next })
  }

  const inputClass =
    'w-12 text-center text-sm font-semibold border border-gray-200 rounded-md py-0.5 bg-white focus:ring-2 focus:ring-sky-500/30 focus:border-sky-400'

  if (compact) {
    return (
      <div className="flex flex-wrap gap-3 text-xs text-gray-600">
        <label className="flex items-center gap-1">
          Value
          <input
            type="number"
            min={1}
            max={10}
            className={inputClass}
            defaultValue={value_score}
            key={`v-${value_score}`}
            onBlur={(e) => commitMetric('value_score', e.target.value)}
          />
        </label>
        <label className="flex items-center gap-1">
          Likely
          <input
            type="number"
            min={1}
            max={10}
            className={inputClass}
            defaultValue={probability}
            key={`p-${probability}`}
            onBlur={(e) => commitMetric('probability', e.target.value)}
          />
        </label>
        <label className="flex items-center gap-1">
          Difficulty
          <input
            type="number"
            min={1}
            max={10}
            className={inputClass}
            defaultValue={difficulty}
            key={`d-${difficulty}`}
            onBlur={(e) => commitMetric('difficulty', e.target.value)}
          />
        </label>
      </div>
    )
  }

  return (
    <div className="flex gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-col items-center">
        <RadialMetric label="Value" value={value_score} tone="emerald" />
        <input
          type="number"
          min={1}
          max={10}
          aria-label="Value score"
          className={`${inputClass} -mt-6`}
          defaultValue={value_score}
          key={`v-${value_score}`}
          onBlur={(e) => commitMetric('value_score', e.target.value)}
        />
      </div>
      <div className="flex flex-col items-center">
        <RadialMetric label="Likely" value={probability} tone="sky" />
        <input
          type="number"
          min={1}
          max={10}
          aria-label="Likelihood score"
          className={`${inputClass} -mt-6`}
          defaultValue={probability}
          key={`p-${probability}`}
          onBlur={(e) => commitMetric('probability', e.target.value)}
        />
      </div>
      <div className="flex flex-col items-center">
        <RadialMetric label="Difficulty" value={difficulty} tone="amber" />
        <input
          type="number"
          min={1}
          max={10}
          aria-label="Difficulty score"
          className={`${inputClass} -mt-6`}
          defaultValue={difficulty}
          key={`d-${difficulty}`}
          onBlur={(e) => commitMetric('difficulty', e.target.value)}
        />
      </div>
    </div>
  )
}

function GanttChart({ streams, roadmap }: { streams: RsStream[]; roadmap: RsRoadmap | null }) {
  if (!roadmap?.segments.length) {
    return <p className="text-sm text-gray-500">Build a roadmap to see the timeline.</p>
  }
  const maxWeek =
    Math.max(
      ...roadmap.segments.map((s) => s.start_week + s.duration_weeks),
      roadmap.projected_cumulative_revenue_usd.length
    ) || 12

  return (
    <div className="space-y-3">
      {roadmap.segments.map((seg) => {
        const stream = streams.find((s) => s.id === seg.stream_id)
        if (!stream) return null
        const left = (seg.start_week / maxWeek) * 100
        const width = Math.max(4, (seg.duration_weeks / maxWeek) * 100)
        return (
          <div key={seg.stream_id} className="space-y-1">
            <div className="flex justify-between text-xs text-gray-600">
              <span className="font-medium text-gray-800 truncate pr-2">{stream.title}</span>
              <span>
                {seg.duration_weeks
                  ? `wk ${seg.start_week + 1}–${seg.start_week + seg.duration_weeks}`
                  : `wk ${seg.start_week + 1} · no setup`}
                {!roadmap.scenario && seg.parallel_group ? ' · parallel' : ''}
              </span>
            </div>
            <div className="relative h-3 rounded-full bg-gray-100 overflow-hidden">
              <div
                className="absolute top-0 h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500"
                style={{ left: `${left}%`, width: `${width}%` }}
              />
            </div>
          </div>
        )
      })}
      {roadmap.projected_cumulative_revenue_usd.length > 0 && (
        <p className="text-xs text-gray-500 pt-2 border-t">
          Projected cumulative revenue by end of horizon:{' '}
          <strong>
            {formatProjection(
              roadmap.projected_cumulative_revenue_usd[
                roadmap.projected_cumulative_revenue_usd.length - 1
              ]
            )}
          </strong>
        </p>
      )}
      {roadmap.notes && <p className="text-sm text-gray-600">{roadmap.notes}</p>}
      {!roadmap.scenario && (
        <p className="text-xs text-amber-800">
          Saved legacy roadmap. Choose a scenario to refresh its projections.
        </p>
      )}
    </div>
  )
}

function BranchStreamRow({
  branch,
  recommended,
  expanded,
  loadingPlan,
  onToggle,
  onToggleSelect,
  onTogglePlan,
  onRemove,
  onPatch,
  onMonthlyDraftChange,
}: {
  branch: RsStream
  recommended: boolean
  expanded: boolean
  loadingPlan: boolean
  onToggle: () => void
  onToggleSelect: () => void
  onTogglePlan: () => void
  onRemove: () => void
  onPatch: (patch: StreamEditablePatch) => void
  onMonthlyDraftChange: (raw: string) => void
}) {
  return (
    <div className="rounded-lg border border-violet-200 bg-violet-50/40 p-3 space-y-2">
      <div className="flex items-start gap-1">
        <button
          type="button"
          onClick={onToggle}
          className="p-1 rounded-md text-violet-700 hover:bg-white/80 shrink-0 mt-1"
          aria-label={expanded ? 'Collapse branch' : 'Expand branch'}
          aria-expanded={expanded}
        >
          {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
        <div className="flex-1 min-w-0 space-y-1">
          {recommended && (
            <span className="inline-block rounded-full bg-amber-200 px-2 py-0.5 text-xs font-medium text-amber-900">
              Top pick
            </span>
          )}
          <StreamEditableDetails
            stream={branch}
            onCommit={onPatch}
            onMonthlyDraftChange={onMonthlyDraftChange}
            compact={!expanded}
            showDescription={expanded}
          />
          {!expanded && (
            <p className="text-xs text-gray-600 line-clamp-2 pl-0.5">{branch.description}</p>
          )}
        </div>
        <div className="flex gap-1 shrink-0 items-start">
          <EditableStreamMetrics
            value_score={branch.value_score}
            probability={branch.probability}
            difficulty={branch.difficulty}
            onCommit={onPatch}
            compact
          />
          <button
            type="button"
            onClick={onRemove}
            className="p-1 rounded-md text-gray-400 hover:text-gray-700 hover:bg-white/80 shrink-0"
            aria-label={`Remove ${branch.title}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      {expanded && (
        <>
          <p className="text-xs text-gray-500 pl-7">{branch.rationale}</p>
          <p className="pl-7 text-xs text-gray-600">
            {formatMoney(branch.estimated_monthly_revenue_usd)}/mo
          </p>
          <div className="flex flex-wrap gap-3 items-center pl-6 pt-1">
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={branch.selected} onChange={onToggleSelect} />
              On roadmap
            </label>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={branch.included_in_plan} onChange={onTogglePlan} />
              In plan
            </label>
          </div>
          {loadingPlan && (
            <p className="flex items-center gap-2 text-xs text-gray-500 pl-6">
              <Loader2 className="h-3 w-3 animate-spin" /> Building action plan…
            </p>
          )}
          {!loadingPlan && branch.action_plan && (
            <div className="border-t border-violet-200 pt-2 pl-6 text-sm">
              <ActionPlanView plan={branch.action_plan} />
            </div>
          )}
        </>
      )}
    </div>
  )
}

function StreamCard({
  stream,
  branches,
  recommendedId,
  expanded,
  expandedBranchId,
  loadingPlan,
  branchLoadingId,
  onToggleSelect,
  onTogglePlan,
  onExpand,
  onToggleBranch,
  onBranchToggleSelect,
  onBranchTogglePlan,
  onRemove,
  onRemoveBranch,
  onPatch,
  onBranchPatch,
  onMonthlyDraftChange,
  onBranchMonthlyDraftChange,
}: {
  stream: RsStream
  branches: RsStream[]
  recommendedId: string | null
  expanded: boolean
  expandedBranchId: string | null
  loadingPlan: boolean
  branchLoadingId: string | null
  onToggleSelect: () => void
  onTogglePlan: () => void
  onExpand: () => void
  onToggleBranch: (branchId: string) => void
  onBranchToggleSelect: (branchId: string) => void
  onBranchTogglePlan: (branchId: string) => void
  onRemove: () => void
  onRemoveBranch: (branchId: string) => void
  onPatch: (patch: StreamEditablePatch) => void
  onBranchPatch: (branchId: string, patch: StreamEditablePatch) => void
  onMonthlyDraftChange: (raw: string) => void
  onBranchMonthlyDraftChange: (branchId: string, raw: string) => void
}) {
  const recommended = stream.id === recommendedId
  return (
    <div
      className={`rounded-xl border p-4 space-y-3 ${recommended ? 'border-amber-300 bg-amber-50/50' : 'border-gray-200 bg-white'}`}
    >
      <div className="flex flex-wrap items-start gap-3 justify-between">
        <div className="flex-1 min-w-[200px]">
          <div className="flex items-center gap-2 flex-wrap mb-2">
            {recommended && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 font-medium">
                Top pick
              </span>
            )}
            {stream.source === 'ai_branch' && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-violet-100 text-violet-800">
                AI branch
              </span>
            )}
            <button
              type="button"
              onClick={onRemove}
              className="p-1 rounded-md text-gray-400 hover:text-gray-700 hover:bg-gray-100 shrink-0 ml-auto"
              aria-label={`Remove ${stream.title}`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <StreamEditableDetails
            stream={stream}
            onCommit={onPatch}
            onMonthlyDraftChange={onMonthlyDraftChange}
          />
          <p className="text-xs text-gray-500 mt-2">{stream.rationale}</p>
        </div>
        <EditableStreamMetrics
          value_score={stream.value_score}
          probability={stream.probability}
          difficulty={stream.difficulty}
          onCommit={onPatch}
        />
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-gray-600">
        <span>Est. {stream.estimated_months ?? '?'} mo to revenue</span>
        <span className="capitalize">{stream.kind}</span>
      </div>
      <div className="flex flex-wrap gap-3 items-center">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={stream.selected} onChange={onToggleSelect} />
          On roadmap
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={stream.included_in_plan} onChange={onTogglePlan} />
          In detailed plan
        </label>
        <button
          type="button"
          onClick={onExpand}
          className="text-sm font-medium text-sky-700 hover:underline ml-auto"
        >
          {expanded ? 'Hide action plan' : 'Analyze how to do this'}
        </button>
      </div>
      {branches.length > 0 && (
        <div className="border-t pt-3 space-y-2">
          <p className="text-xs font-semibold text-violet-800 uppercase tracking-wide">
            Branch opportunities ({branches.length})
          </p>
          <div className="space-y-2 pl-2 border-l-2 border-violet-200">
            {branches.map((branch) => (
              <BranchStreamRow
                key={branch.id}
                branch={branch}
                recommended={branch.id === recommendedId}
                expanded={expandedBranchId === branch.id}
                loadingPlan={branchLoadingId === branch.id}
                onToggle={() => onToggleBranch(branch.id)}
                onToggleSelect={() => onBranchToggleSelect(branch.id)}
                onTogglePlan={() => onBranchTogglePlan(branch.id)}
                onRemove={() => onRemoveBranch(branch.id)}
                onPatch={(patch) => onBranchPatch(branch.id, patch)}
                onMonthlyDraftChange={(raw) => onBranchMonthlyDraftChange(branch.id, raw)}
              />
            ))}
          </div>
        </div>
      )}
      {expanded && (
        <div className="border-t pt-3 text-sm">
          {loadingPlan && (
            <p className="flex items-center gap-2 text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Building action plan…
            </p>
          )}
          {!loadingPlan && stream.action_plan && <ActionPlanView plan={stream.action_plan} />}
        </div>
      )}
    </div>
  )
}

function ActionPlanView({ plan }: { plan: RsStreamActionPlan }) {
  const steps = plan.steps.slice(0, 4)
  return (
    <ol className="list-decimal pl-5 space-y-1.5 text-sm text-gray-800">
      {steps.map((step, index) => (
        <li key={`${step.title}-${index}`}>
          <span className="font-medium">{step.title}</span>
          {step.description.trim() ? (
            <span className="text-gray-600">
              {' '}
              — {step.description.trim().slice(0, 100)}
              {step.description.length > 100 ? '…' : ''}
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  )
}

function formatSessionDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Unknown'
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function streamsToPayload(streams: RsStream[]) {
  return streams.map((s) => ({
    id: s.id,
    title: s.title,
    description: s.description,
    kind: s.kind,
    source: s.source,
    parent_stream_id: s.parent_stream_id,
    difficulty: s.difficulty,
    probability: s.probability,
    value_score: s.value_score,
    estimated_months: s.estimated_months,
    estimated_monthly_revenue_usd: s.estimated_monthly_revenue_usd,
    rationale: s.rationale,
    selected: s.selected,
    included_in_plan: s.included_in_plan,
    sort_order: s.sort_order,
  }))
}

function RevenueStreamerContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [session, setSession] = useState<RsSession | null>(null)
  const sessionRef = useRef<RsSession | null>(null)
  const [streams, setStreams] = useState<RsStream[]>([])
  const streamsRef = useRef<RsStream[]>([])
  const savedStreamsRef = useRef<RsStream[]>([])
  const streamSaves = useRef<Promise<void> | null>(null)
  const [savingStreams, setSavingStreams] = useState(false)
  const [lifeContext, setLifeContext] = useState<RsLifeContext>(EMPTY_LIFE_CONTEXT)
  const [monthlyDraftById, setMonthlyDraftById] = useState<Record<string, string>>({})

  const [history, setHistory] = useState<RsSessionListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [streamText, setStreamText] = useState('')
  const [goalRevenue, setGoalRevenue] = useState('')
  const [goalMonths, setGoalMonths] = useState('')
  const [parallelSetups, setParallelSetups] = useState<1 | 2>(1)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [expandedBranchId, setExpandedBranchId] = useState<string | null>(null)
  const [planLoadingId, setPlanLoadingId] = useState<string | null>(null)
  const [portfolioSummary, setPortfolioSummary] = useState<string | null>(null)
  const [analyzeFromCache, setAnalyzeFromCache] = useState(false)
  const [forceFreshAnalyze, setForceFreshAnalyze] = useState(false)
  const startedRef = useRef<number | null>(null)

  const step = session?.status ?? 'write'
  const recommendedId = session?.recommended_stream_id ?? null
  const detailedPlan = session?.detailed_plan ?? null
  const roadmap = session?.roadmap ?? null
  const rev = goalRevenue.trim() ? Number(goalRevenue.replace(/,/g, '')) : null
  const months = goalMonths.trim() ? Number(goalMonths) : null
  const validGoals =
    (rev === null || (Number.isFinite(rev) && rev >= 0 && rev <= 1_000_000_000)) &&
    (months === null || (Number.isInteger(months) && months >= 1 && months <= 120))
  const goalsDirty =
    rev !== (session?.goal_revenue_usd ?? null) || months !== (session?.goal_months ?? null)
  const roadmapDirty = goalsDirty || parallelSetups !== (roadmap?.parallel_setups ?? 1)
  const comparison = useMemo(() => {
    const selected = streams.filter((s) => s.selected)
    if (!selected.length || !validGoals) return []
    return RS_SCENARIOS.map((scenario) => ({
      scenario,
      roadmap: buildRevenueRoadmap(selected, rev, months, scenario, parallelSetups),
    }))
  }, [streams, validGoals, rev, months, parallelSetups])

  const syncSessionUrl = useCallback(
    (sessionId: string | null) => {
      const current = new URLSearchParams(window.location.search).get('sessionId')
      if (sessionId && current === sessionId) return
      if (!sessionId && !current) return
      const next = sessionId
        ? `/modules/revenue-streamer?sessionId=${sessionId}`
        : '/modules/revenue-streamer'
      router.replace(next, { scroll: false })
    },
    [router]
  )

  const applyPayload = useCallback(
    (data: {
      session: RsSession | null
      streams?: RsStream[]
      history?: RsSessionListItem[]
      lifeContext?: RsLifeContext
    }) => {
      sessionRef.current = data.session
      streamsRef.current = data.streams ?? []
      savedStreamsRef.current = streamsRef.current
      setSession(data.session)
      setStreams(streamsRef.current)
      setMonthlyDraftById({})
      setAnalyzeFromCache(false)
      setParallelSetups(data.session?.roadmap?.parallel_setups ?? 1)
      if (data.lifeContext) setLifeContext(data.lifeContext)
      if (data.history) setHistory(data.history)
      if (data.session) {
        setStreamText(data.session.stream_text ?? '')
        setGoalRevenue(
          data.session.goal_revenue_usd != null ? String(data.session.goal_revenue_usd) : ''
        )
        setGoalMonths(data.session.goal_months != null ? String(data.session.goal_months) : '')
        const snap = data.session.context_snapshot as Record<string, unknown> | null | undefined
        const summary =
          typeof snap?.portfolio_summary === 'string' ? snap.portfolio_summary.trim() : ''
        setPortfolioSummary(summary || null)
        syncSessionUrl(data.session.id)
      }
    },
    [syncSessionUrl]
  )

  const openPastSession = useCallback(
    async (sessionId: string) => {
      setBusy(true)
      setError(null)
      try {
        await streamSaves.current
        const res = await fetch(`/api/modules/${MODULE_ID}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, reopenSession: true }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Could not open session')
        applyPayload(data)
        setExpandedId(null)
        setExpandedBranchId(null)
        startedRef.current = Date.now()
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not open session')
      } finally {
        setBusy(false)
      }
    },
    [applyPayload]
  )

  const initialUrlSessionIdRef = useRef<string | null>(
    (() => {
      const fromUrl = searchParams.get('sessionId')
      return fromUrl && SESSION_ID_RE.test(fromUrl) ? fromUrl : null
    })()
  )

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const urlSessionId = initialUrlSessionIdRef.current
        if (urlSessionId) {
          const res = await fetch(`/api/modules/${MODULE_ID}?sessionId=${urlSessionId}`)
          const data = await res.json()
          if (!res.ok) throw new Error(data.error || 'Could not open session')
          if (cancelled) return
          applyPayload(data)
        } else {
          const res = await fetch(`/api/modules/${MODULE_ID}`)
          const data = await res.json()
          if (!res.ok) throw new Error(data.error || 'Load failed')
          if (cancelled) return
          if (data.session) {
            applyPayload(data)
          } else {
            const created = await fetch(`/api/modules/${MODULE_ID}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ startNew: true }),
            })
            const createdData = await created.json()
            if (!created.ok) throw new Error(createdData.error || 'Failed to start session')
            if (cancelled) return
            applyPayload(createdData)
          }
        }
        startedRef.current = Date.now()
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [applyPayload])

  useEffect(() => {
    fetch('/api/modules/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ moduleId: MODULE_ID }),
    }).catch(() => {})
  }, [])

  const saveStreams = (
    next: RsStream[],
    changed: RsStream[],
    removed: string[] = [],
    status?: RsStep
  ) => {
    if (!session) return
    const sessionId = session.id
    streamsRef.current = next
    setStreams(next)
    setSavingStreams(true)
    setError(null)
    const pending = (streamSaves.current ?? Promise.resolve()).then(async () => {
      const res = await fetch(`/api/modules/${MODULE_ID}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          expectedRevision: sessionRef.current?.revision,
          status,
          streams: streamsToPayload(changed),
          removeStreamIds: removed,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not save streams')
      sessionRef.current = data.session
      savedStreamsRef.current = data.streams
      setSession(data.session)
      if (streamSaves.current === pending) {
        streamsRef.current = data.streams
        setStreams(data.streams)
      }
    })
    streamSaves.current = pending
    void pending
      .catch(async (error: Error) => {
        if (streamSaves.current !== pending) return
        setError(error.message)
        // Reconcile optimistic state to the last committed version. Don't replay stale edits.
        streamsRef.current = savedStreamsRef.current
        setStreams(savedStreamsRef.current)
        setMonthlyDraftById({})
        try {
          const res = await fetch(`/api/modules/${MODULE_ID}?sessionId=${sessionId}`)
          if (res.ok && streamSaves.current === pending) {
            const data = (await res.json()) as RsExercisePayload
            if (streamSaves.current === pending) applyPayload(data)
          }
        } catch {
          // Keep the save error visible and leave export/commit protected by revision checks.
        }
      })
      .finally(() => {
        if (streamSaves.current === pending) {
          streamSaves.current = null
          setSavingStreams(false)
        }
      })
  }

  const ensureSession = async (): Promise<RsSession | null> => {
    if (sessionRef.current) return sessionRef.current
    const res = await fetch(`/api/modules/${MODULE_ID}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ startNew: true }),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Could not start session')
    applyPayload(data)
    return data.session as RsSession
  }

  const runAnalyze = async () => {
    const text = streamText.trim()
    if (text.length < 40) {
      setError(
        'Write at least a few sentences (about 40+ characters) about ways you could make money.'
      )
      return
    }
    setBusy(true)
    setError(null)
    try {
      await streamSaves.current
      const active = await ensureSession()
      if (!active) {
        throw new Error('Could not start a session. Refresh the page and try again.')
      }
      const res = await fetch(`/api/modules/${MODULE_ID}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: active.id,
          expectedRevision: active.revision,
          streamText: text,
          forceRefresh: forceFreshAnalyze,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        error?: string
        session?: RsSession
        streams?: RsStream[]
        analyze?: { fromCache?: boolean; portfolioSummary?: string; modelId?: string }
      }
      if (!res.ok) {
        throw new Error(
          data.error ||
            (res.status === 409
              ? 'Revenue Streamer database setup is incomplete. Apply migration 107_revenue_streamer.sql in Supabase.'
              : `Analysis failed (${res.status})`)
        )
      }
      if (!data.session) {
        throw new Error('Analysis returned no session data.')
      }
      applyPayload({ session: data.session, streams: data.streams })
      if (data.analyze?.portfolioSummary) {
        setPortfolioSummary(data.analyze.portfolioSummary)
      }
      setAnalyzeFromCache(data.analyze?.fromCache === true)
      if (forceFreshAnalyze) setForceFreshAnalyze(false)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Analysis failed'
      setError(message)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setBusy(false)
    }
  }

  const loadStreamPlan = async (streamId: string, opts?: { branch?: boolean }) => {
    if (!session || planLoadingId || busy) return
    if (opts?.branch) {
      setExpandedBranchId(streamId)
    } else {
      setExpandedId(streamId)
      setExpandedBranchId(null)
    }
    if (streamsRef.current.find((s) => s.id === streamId)?.action_plan) return
    setPlanLoadingId(streamId)
    try {
      await streamSaves.current
      const active = sessionRef.current!
      const res = await fetch(`/api/modules/${MODULE_ID}/stream-plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: active.id, expectedRevision: active.revision, streamId }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      applyPayload(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Plan failed')
    } finally {
      setPlanLoadingId(null)
    }
  }

  const runRoadmap = async (scenario: RsScenario) => {
    if (!session) return
    setBusy(true)
    setError(null)
    try {
      await streamSaves.current
      const active = sessionRef.current!
      const ids = streamsRef.current.filter((s) => s.selected).map((s) => s.id)
      if (!ids.length) throw new Error('Select at least one stream for the roadmap.')
      const res = await fetch(`/api/modules/${MODULE_ID}/roadmap`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: active.id,
          expectedRevision: active.revision,
          streamIds: ids,
          scenario,
          parallelSetups,
          goalRevenueUsd: rev,
          goalMonths: months,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      applyPayload(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Roadmap failed')
    } finally {
      setBusy(false)
    }
  }

  const runDetailedPlan = async () => {
    if (!session) return
    setBusy(true)
    setError(null)
    try {
      await streamSaves.current
      const active = sessionRef.current!
      const ids = streamsRef.current.filter((s) => s.included_in_plan).map((s) => s.id)
      if (!ids.length) throw new Error('Include at least one stream in the plan.')
      const res = await fetch(`/api/modules/${MODULE_ID}/detailed-plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: active.id,
          expectedRevision: active.revision,
          streamIds: ids,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      applyPayload(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Plan generation failed')
    } finally {
      setBusy(false)
    }
  }

  const commitPlan = async () => {
    if (!session) return
    setBusy(true)
    setError(null)
    try {
      await streamSaves.current
      const active = sessionRef.current!
      const res = await fetch(`/api/modules/${MODULE_ID}/commit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: active.id,
          expectedRevision: active.revision,
          createRevenueGoal: true,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      applyPayload(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Commit failed')
    } finally {
      setBusy(false)
    }
  }

  const downloadPdf = async () => {
    if (!session) return
    setBusy(true)
    setError(null)
    try {
      await streamSaves.current
      const active = sessionRef.current!
      const res = await fetch(
        `/api/modules/${MODULE_ID}/download?sessionId=${active.id}&revision=${active.revision}`
      )
      if (!res.ok) throw new Error((await res.json()).error || 'PDF export failed')
      const url = URL.createObjectURL(await res.blob())
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `revenue-streamer-plan-${active.id.slice(0, 8)}.pdf`
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF export failed')
    } finally {
      setBusy(false)
    }
  }

  const resetWorkspace = () => {
    setStreamText('')
    setGoalRevenue('')
    setGoalMonths('')
    setExpandedId(null)
    setExpandedBranchId(null)
    setAnalyzeFromCache(false)
    setForceFreshAnalyze(false)
    startedRef.current = Date.now()
  }

  const saveToHistory = async () => {
    if (!session) return
    if (!validGoals) {
      setError('Enter a valid USD target and timeframe before saving.')
      return
    }
    const text = streamText.trim()
    if (text.length < 10 && streams.length === 0) {
      setError('Add a revenue write-up or analyze streams before saving to past sessions.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await streamSaves.current
      const active = sessionRef.current!
      const minutesSpent = startedRef.current
        ? Math.max(1, Math.round((Date.now() - startedRef.current) / 60_000))
        : null
      const res = await fetch(`/api/modules/${MODULE_ID}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: active.id,
          expectedRevision: active.revision,
          archiveSession: true,
          streamText: text,
          status: step,
          goalRevenueUsd: rev,
          goalMonths: months,
          minutesSpent,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Save failed')
      applyPayload(data)
      resetWorkspace()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setBusy(false)
    }
  }

  const startNew = async () => {
    setBusy(true)
    try {
      await streamSaves.current
      const res = await fetch(`/api/modules/${MODULE_ID}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startNew: true }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      applyPayload(data)
      resetWorkspace()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start session')
    } finally {
      setBusy(false)
    }
  }

  const goToStep = async (next: RsStep) => {
    if (!session || next === step) return
    if (!validGoals) {
      setError('Enter a valid USD target and timeframe before continuing.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await streamSaves.current
      const active = sessionRef.current!
      const res = await fetch(`/api/modules/${MODULE_ID}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: active.id,
          expectedRevision: active.revision,
          status: next,
          streamText: streamText.trim(),
          goalRevenueUsd: rev,
          goalMonths: months,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not change step')
      applyPayload(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change step')
    } finally {
      setBusy(false)
    }
  }

  const streamTree = useMemo(() => {
    const children = new Map<string, RsStream[]>()
    const roots: RsStream[] = []
    for (const stream of streams) {
      if (stream.parent_stream_id) {
        const list = children.get(stream.parent_stream_id) ?? []
        list.push(stream)
        children.set(stream.parent_stream_id, list)
      } else {
        roots.push(stream)
      }
    }
    roots.sort((a, b) => streamPriorityRank(b) - streamPriorityRank(a))
    for (const [parentId, list] of children) {
      children.set(
        parentId,
        [...list].sort((a, b) => streamPriorityRank(b) - streamPriorityRank(a))
      )
    }
    return { roots, children }
  }, [streams])

  const scoreManualStream = (stream: RsStream): RsStream => {
    const monthly = stream.estimated_monthly_revenue_usd ?? 0
    const scores = computeStreamScores(
      {
        title: stream.title,
        description: stream.description,
        kind: stream.kind,
        source: stream.source,
        estimated_monthly_revenue_usd: monthly,
        estimated_months: stream.estimated_months ?? undefined,
      },
      lifeContext
    )
    return {
      ...stream,
      value_score: scores.value_score,
      probability: scores.probability,
      difficulty: scores.difficulty,
      estimated_months: scores.estimated_months,
      rationale: scores.rationale,
    }
  }

  const setMonthlyDraft = useCallback((streamId: string, raw: string) => {
    setMonthlyDraftById((prev) => {
      if (!raw) {
        if (!(streamId in prev)) return prev
        const next = { ...prev }
        delete next[streamId]
        return next
      }
      return { ...prev, [streamId]: raw }
    })
  }, [])

  const addManualStream = () => {
    if (!session) return
    setError(null)
    const id = crypto.randomUUID()
    const sortOrder = streamsRef.current.reduce((max, s) => Math.max(max, s.sort_order), -1) + 1
    const draft: RsStream = {
      id,
      session_id: session.id,
      title: 'New revenue stream',
      description: '',
      kind: 'service',
      source: 'user',
      parent_stream_id: null,
      difficulty: 5,
      probability: 5,
      value_score: 5,
      estimated_months: 3,
      estimated_monthly_revenue_usd: null,
      rationale: 'Added manually. Adjust the estimates and scores as you learn more.',
      action_plan: null,
      selected: true,
      included_in_plan: true,
      sort_order: sortOrder,
      gantt_start_week: null,
      gantt_duration_weeks: null,
      created_goal_id: null,
      created_project_id: null,
    }
    const scored = scoreManualStream(draft)
    const nextStreams = [...streamsRef.current, scored]
    setExpandedId(id)
    saveStreams(nextStreams, [scored], [], session.status === 'write' ? 'streams' : undefined)
  }

  const patchStream = (streamId: string, patch: Partial<RsStream>) => {
    if (patch.estimated_monthly_revenue_usd !== undefined) {
      setMonthlyDraft(streamId, '')
    }
    const current = streamsRef.current.find((s) => s.id === streamId)
    if (!current) return
    const merged = { ...current, ...patch }
    if (patch.difficulty !== undefined) merged.difficulty = clampStreamMetric(patch.difficulty)
    if (patch.probability !== undefined) merged.probability = clampStreamMetric(patch.probability)
    if (patch.value_score !== undefined) merged.value_score = clampStreamMetric(patch.value_score)
    saveStreams(
      streamsRef.current.map((s) => (s.id === streamId ? merged : s)),
      [merged]
    )
  }

  const removeStream = (streamId: string) => {
    const removeIds = new Set<string>([streamId])
    for (const id of removeIds) {
      for (const s of streamsRef.current) {
        if (s.parent_stream_id === id) removeIds.add(s.id)
      }
    }
    const next = streamsRef.current.filter((s) => !removeIds.has(s.id))
    if (expandedId && removeIds.has(expandedId)) setExpandedId(null)
    if (expandedBranchId && removeIds.has(expandedBranchId)) setExpandedBranchId(null)
    saveStreams(next, [], [...removeIds])
  }

  const toggleBranch = (branchId: string) => {
    if (expandedBranchId === branchId) {
      setExpandedBranchId(null)
      return
    }
    void loadStreamPlan(branchId, { branch: true })
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-sky-600" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="flex items-center gap-3 mb-6">
          <Link href="/modules" className="text-gray-500 hover:text-gray-800">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <Coins className="h-8 w-8 text-amber-500" />
          <div className="flex-1">
            <h1 className="text-2xl font-bold text-gray-900">Revenue Streamer</h1>
            <p className="text-sm text-gray-600">
              Map income streams, rank upside, and ship a roadmap to your dashboard.
            </p>
          </div>
          <button
            type="button"
            disabled={busy || Boolean(planLoadingId) || !session}
            onClick={() => void saveToHistory()}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            Save
          </button>
        </div>

        <nav className="flex flex-wrap gap-2 mb-6" aria-label="Revenue Streamer steps">
          {RS_STEPS.map((s) => {
            const isActive = s === step
            const canOpen = Boolean(
              session && (s !== 'complete' || session.plan_committed_at || isActive)
            )
            return (
              <button
                key={s}
                type="button"
                disabled={!canOpen || busy || Boolean(planLoadingId)}
                onClick={() => void goToStep(s)}
                aria-current={isActive ? 'step' : undefined}
                title={STEP_META[s].title}
                className={`text-xs px-3 py-1.5 rounded-full font-medium transition-colors disabled:cursor-not-allowed ${
                  isActive
                    ? 'bg-sky-600 text-white shadow-sm'
                    : canOpen
                      ? 'bg-sky-100 text-sky-800 hover:bg-sky-200'
                      : 'bg-gray-100 text-gray-400'
                }`}
              >
                {STEP_META[s].label}
              </button>
            )
          })}
        </nav>

        {error && (
          <div role="alert" className="mb-4 p-3 rounded-lg bg-red-50 text-red-800 text-sm">
            {error}
          </div>
        )}

        <fieldset
          disabled={busy || Boolean(planLoadingId)}
          aria-labelledby="revenue-streamer-step-title"
          className="bg-white rounded-2xl border shadow-sm p-6 mb-6 min-w-0"
        >
          <h2 id="revenue-streamer-step-title" className="text-lg font-semibold">
            {STEP_META[step].title}
          </h2>
          <p className="text-sm text-gray-600 mt-1">{STEP_META[step].hint}</p>

          {step === 'write' && (
            <div className="mt-4 space-y-4">
              <textarea
                className="w-full min-h-[220px] rounded-xl border p-4 text-sm"
                aria-label="Ways you could make money"
                placeholder="I could freelance… sell… teach… license… consulting… rental… content…"
                value={streamText}
                onChange={(e) => setStreamText(e.target.value)}
              />
              <label className="flex items-start gap-2 text-sm text-gray-600 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-1 rounded border-gray-300"
                  checked={forceFreshAnalyze}
                  onChange={(e) => setForceFreshAnalyze(e.target.checked)}
                />
                <span>
                  Force fresh AI run (skip session cache). Leave off to reuse results when your
                  write-up unchanged — free, instant.
                </span>
              </label>
              {streams.length > 0 && (
                <p className="text-sm text-gray-600">
                  Re-analysis keeps your streams, edits, and selections. New suggestions are off
                  until you choose them.
                </p>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={runAnalyze}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 text-white font-medium disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {streams.length ? 'Re-analyze revenue streams' : 'Analyze revenue streams'}
              </button>
            </div>
          )}

          {step === 'streams' && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={busy || !session}
                  onClick={() => void addManualStream()}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  Add revenue stream
                </button>
                {streamTree.roots.length === 0 && (
                  <p className="text-sm text-gray-500">
                    No streams yet — add one manually or run Analyze on the Write step.
                  </p>
                )}
              </div>
              {analyzeFromCache && (
                <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-2">
                  Served from session cache (same text) — no API tokens used.
                </p>
              )}
              {portfolioSummary && (
                <p className="text-sm text-gray-800 bg-slate-50 border border-slate-200 rounded-xl p-4 leading-relaxed">
                  {portfolioSummary}
                </p>
              )}
              <p className="text-xs text-gray-500">
                One strategic pass with <span className="font-medium">gpt-6-luna</span> on your
                write-up (not full Advisor profile). Optional short goals/About snippet only. Re-run
                Analyze with unchanged text to use cache. Edits save on blur. Value, likelihood, and
                difficulty are editable (1–10), and changing another field won’t reset them.
              </p>
              {savingStreams && (
                <p role="status" className="text-xs text-gray-500">
                  Saving stream changes…
                </p>
              )}
              {streamTree.roots.map((stream) => (
                <StreamCard
                  key={stream.id}
                  stream={stream}
                  branches={streamTree.children.get(stream.id) ?? []}
                  recommendedId={recommendedId}
                  expanded={expandedId === stream.id}
                  expandedBranchId={expandedBranchId}
                  loadingPlan={planLoadingId === stream.id}
                  branchLoadingId={planLoadingId}
                  onToggleSelect={() => patchStream(stream.id, { selected: !stream.selected })}
                  onTogglePlan={() =>
                    patchStream(stream.id, { included_in_plan: !stream.included_in_plan })
                  }
                  onExpand={() =>
                    expandedId === stream.id ? setExpandedId(null) : void loadStreamPlan(stream.id)
                  }
                  onToggleBranch={toggleBranch}
                  onBranchToggleSelect={(branchId) => {
                    const b = streams.find((s) => s.id === branchId)
                    if (b) patchStream(branchId, { selected: !b.selected })
                  }}
                  onBranchTogglePlan={(branchId) => {
                    const b = streams.find((s) => s.id === branchId)
                    if (b) patchStream(branchId, { included_in_plan: !b.included_in_plan })
                  }}
                  onRemove={() => removeStream(stream.id)}
                  onRemoveBranch={(branchId) => removeStream(branchId)}
                  onPatch={(patch) => patchStream(stream.id, patch)}
                  onBranchPatch={(branchId, patch) => patchStream(branchId, patch)}
                  onMonthlyDraftChange={(raw) => setMonthlyDraft(stream.id, raw)}
                  onBranchMonthlyDraftChange={(branchId, raw) => setMonthlyDraft(branchId, raw)}
                />
              ))}
              <StreamRevenueTotals streams={streams} monthlyDraftById={monthlyDraftById} />
              <button
                type="button"
                onClick={() => goToStep('goals')}
                className="inline-flex items-center gap-2 text-sky-700 font-medium"
              >
                Continue to goals <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {step === 'goals' && (
            <div className="mt-4 space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="block text-sm">
                  Cumulative revenue goal (USD)
                  <input
                    className="mt-1 w-full border rounded-lg px-3 py-2"
                    value={goalRevenue}
                    onChange={(e) => setGoalRevenue(e.target.value)}
                    placeholder="50000"
                  />
                </label>
                <label className="block text-sm">
                  Timeframe (months)
                  <input
                    className="mt-1 w-full border rounded-lg px-3 py-2"
                    value={goalMonths}
                    onChange={(e) => setGoalMonths(e.target.value)}
                    placeholder="12"
                  />
                </label>
              </div>
              <label className="block max-w-sm text-sm">
                How many streams can you set up at once?
                <select
                  className="mt-1 w-full rounded-lg border px-3 py-2"
                  value={parallelSetups}
                  onChange={(e) => setParallelSetups(e.target.value === '2' ? 2 : 1)}
                >
                  <option value={1}>One at a time</option>
                  <option value={2}>Up to two in parallel</option>
                </select>
              </label>
              <p className="text-sm text-gray-600">
                Compare setups for the same streams. Projections use your estimates and show gross
                revenue before costs or taxes. Parallel setups assume you have capacity for both;
                ongoing workload is not modeled.
              </p>
              {!validGoals && (
                <p className="text-sm text-red-700">
                  Enter a valid USD target and a whole timeframe of 1–120 months.
                </p>
              )}
              {validGoals && !comparison.length && (
                <p className="text-sm text-gray-600">
                  Turn on “On roadmap” for at least one stream to compare scenarios.
                </p>
              )}
              {comparison.length > 0 &&
                new Set(
                  comparison.map(({ roadmap: preview }) =>
                    preview.segments.map((seg) => seg.stream_id).join(',')
                  )
                ).size === 1 && (
                  <p className="text-sm text-gray-600">
                    These inputs produce the same order in all three scenarios.
                  </p>
                )}
              {comparison.length > 0 && (
                <div className="grid gap-3 md:grid-cols-3">
                  {comparison.map(({ scenario, roadmap: preview }) => {
                    const active = !roadmapDirty && roadmap?.scenario === scenario
                    const firstWeek = Math.min(...preview.segments.map((seg) => seg.start_week))
                    const first = preview.segments
                      .filter((seg) => seg.start_week === firstWeek)
                      .map((seg) => streams.find((s) => s.id === seg.stream_id)?.title)
                      .filter(Boolean)
                      .join(', ')
                    return (
                      <article key={scenario} className="rounded-xl border p-3 space-y-2 text-sm">
                        <h3 className="font-semibold">{ROADMAP_SCENARIOS[scenario].name}</h3>
                        <p className="text-gray-600">{ROADMAP_SCENARIOS[scenario].focus}</p>
                        <p>
                          <strong>Start with:</strong> {first}
                        </p>
                        <p>
                          <strong>First revenue:</strong>{' '}
                          {preview.first_revenue_week == null
                            ? preview.missing_estimates
                              ? 'Not estimable'
                              : 'None projected'
                            : `week ${preview.first_revenue_week}`}
                        </p>
                        <p>
                          <strong>Gross in {months ?? 12} months:</strong>{' '}
                          {formatProjection(preview.projected_cumulative_revenue_usd.at(-1))}
                        </p>
                        {rev !== null && (
                          <p>
                            {preview.target_week === null
                              ? 'Target not reached in this horizon'
                              : `Target reached by week ${preview.target_week}`}
                          </p>
                        )}
                        {!preview.meets_time_goal && (
                          <p className="text-amber-800">
                            Not all setups fit or have a known timeframe.
                          </p>
                        )}
                        {!!preview.missing_estimates && (
                          <p className="text-amber-800">
                            {preview.missing_estimates} missing estimate(s); excluded from revenue.
                          </p>
                        )}
                        <button
                          type="button"
                          disabled={active}
                          onClick={() => void runRoadmap(scenario)}
                          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-700 text-white font-medium disabled:opacity-60"
                        >
                          <TrendingUp className="h-4 w-4" />
                          {active ? 'Current roadmap' : 'Use this roadmap'}
                        </button>
                      </article>
                    )
                  })}
                </div>
              )}
              {roadmapDirty && roadmap && (
                <p className="text-sm text-amber-800">
                  Inputs have changed. Choose a scenario to update the saved roadmap.
                </p>
              )}
              <GanttChart streams={streams} roadmap={roadmapDirty ? null : roadmap} />
              <button
                type="button"
                disabled={!validGoals}
                onClick={() => goToStep('plan')}
                className="inline-flex items-center gap-2 text-sky-700 font-medium"
              >
                Continue to plan <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {step === 'plan' && (
            <div className="mt-4 space-y-4">
              <p className="text-sm text-gray-600">
                “In plan” on the Streams step controls which streams become projects and tasks. The
                roadmap uses its own “On roadmap” choices.
              </p>
              {!detailedPlan?.input_hash && (
                <p className="text-sm text-amber-800">
                  {detailedPlan
                    ? 'This legacy plan is preserved below. Regenerate it before exporting or adding to LifeStacks.'
                    : 'Generate a plan from your current inputs to unlock PDF export and dashboard actions.'}
                </p>
              )}
              {!!session?.plan_committed_at && (
                <p className="text-sm text-gray-600">
                  This session was already added to your dashboard. Changes here won’t overwrite
                  those items.
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={runDetailedPlan}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-violet-600 text-white font-medium"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Target className="h-4 w-4" />
                  )}
                  Generate detailed plan
                </button>
                <button
                  type="button"
                  disabled={savingStreams || !detailedPlan?.input_hash}
                  onClick={downloadPdf}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border font-medium"
                >
                  <Download className="h-4 w-4" /> PDF
                </button>
                <button
                  type="button"
                  disabled={
                    busy ||
                    savingStreams ||
                    !detailedPlan?.input_hash ||
                    !!session?.plan_committed_at
                  }
                  onClick={commitPlan}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-900 text-white font-medium"
                >
                  Add to dashboard
                </button>
              </div>
              {detailedPlan && <MotionPlan plan={detailedPlan} streams={streams} />}
              <GanttChart streams={streams} roadmap={roadmap} />
            </div>
          )}

          {step === 'complete' && (
            <div className="mt-4 space-y-3">
              <p className="flex items-center gap-2 text-emerald-700 font-medium">
                <CheckCircle2 className="h-5 w-5" /> {session?.conclusion}
              </p>
              <Link href="/dashboard" className="text-sky-700 font-medium">
                Open dashboard →
              </Link>
            </div>
          )}
        </fieldset>

        <section className="bg-white rounded-2xl border p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-medium flex items-center gap-2">
              <History className="h-4 w-4" /> Past sessions
            </h3>
            <button
              type="button"
              disabled={busy || Boolean(planLoadingId)}
              onClick={startNew}
              className="text-sm inline-flex items-center gap-1 text-sky-700"
            >
              <Plus className="h-4 w-4" /> New
            </button>
          </div>
          <ul className="space-y-2 text-sm">
            {history.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  disabled={busy || Boolean(planLoadingId)}
                  className={`text-left w-full rounded p-2 disabled:opacity-60 ${
                    session?.id === h.id ? 'bg-sky-50 ring-1 ring-sky-200' : 'hover:bg-gray-50'
                  }`}
                  onClick={() => void openPastSession(h.id)}
                >
                  <span className="font-medium">{formatSessionDate(h.updated_at)}</span>
                  <span className="text-gray-500">
                    {' '}
                    · {h.streams_count} streams · {h.status}
                    {h.completed_at ? ' · Saved' : ''}
                    {session?.id === h.id ? ' · Current' : ''}
                  </span>
                  <p className="text-gray-600 truncate">{h.preview}</p>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}

function MotionPlan({ plan, streams }: { plan: RsDetailedPlan; streams: RsStream[] }) {
  return (
    <div className="border rounded-xl p-4 text-sm space-y-2 max-h-80 overflow-y-auto">
      <h4 className="font-semibold">{plan.title}</h4>
      <p>{plan.executive_summary}</p>
      <ul className="space-y-2 pt-2">
        {plan.actions.slice(0, 40).map((a, i) => {
          const st = streams.find((s) => s.id === a.stream_id)
          return (
            <li key={`${a.title}-${i}`} className="border-t pt-2">
              <strong>
                Wk {a.due_week}: {a.title}
              </strong>
              {st && <span className="text-gray-500"> ({st.title})</span>}
              <p className="text-gray-600">{a.description}</p>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export default function RevenueStreamerPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-sky-600" />
        </div>
      }
    >
      <RevenueStreamerContent />
    </Suspense>
  )
}
