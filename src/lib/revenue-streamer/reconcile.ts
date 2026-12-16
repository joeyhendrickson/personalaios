import type { AnalyzeStreamDraft, RsStream } from './types'

const analysisFields = [
  'title',
  'description',
  'kind',
  'source',
  'difficulty',
  'probability',
  'value_score',
  'estimated_months',
  'estimated_monthly_revenue_usd',
  'rationale',
] as const
type Field = (typeof analysisFields)[number]
type Baseline = Pick<RsStream, Field>
type Entry = { id: string; baseline?: Baseline; overrides?: Field[] }
type Ledger = Record<string, Entry>
export const RECONCILE_KEY = 'stream_analysis_identity_v1'

const normalize = (title: string) =>
  title.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ')
const keyFor = (title: string, parent: string | null) =>
  JSON.stringify([normalize(title), parent ? normalize(parent) : null])

function baseline(draft: AnalyzeStreamDraft): Baseline {
  const {
    title,
    description,
    kind,
    source,
    difficulty,
    probability,
    value_score,
    estimated_months,
    estimated_monthly_revenue_usd,
    rationale,
  } = draft
  return {
    title,
    description,
    kind,
    source,
    difficulty,
    probability,
    value_score,
    estimated_months,
    estimated_monthly_revenue_usd,
    rationale,
  }
}

/**
 * Legacy sessions cannot distinguish edited analysis results from manual rows. Match them
 * conservatively, and leave all of their fields untouched. Never delete on analysis.
 */
export function reconcileAnalysis(
  existing: RsStream[],
  drafts: AnalyzeStreamDraft[],
  recommendedTitle: string,
  snapshot: Record<string, unknown> | null,
  createId: () => string,
  maxStreams = 60
) {
  const ledger: Ledger = { ...(snapshot?.[RECONCILE_KEY] as Ledger | undefined) }
  const byId = new Map(existing.map((stream) => [stream.id, stream]))
  const claimed = new Set(Object.values(ledger).map(({ id }) => id))
  const byKey = new Map<string, RsStream[]>()
  for (const stream of existing) {
    const key = keyFor(stream.title, byId.get(stream.parent_stream_id ?? '')?.title ?? null)
    const candidates = byKey.get(key) ?? []
    candidates.push(stream)
    byKey.set(key, candidates)
  }
  const firstAnalysis = !existing.length && !Object.keys(ledger).length && !snapshot?.analyze_cache
  const roots = new Map<string, string>()
  const resolvedTitles = new Map<string, string>()
  const pending: Array<
    | RsStream
    | (Baseline & {
        id: string
        parent_stream_id: string | null
        selected: boolean
        included_in_plan: boolean
        sort_order: number
      })
  > = []
  let newCount = 0
  let sort = Math.max(-1, ...existing.map((s) => s.sort_order)) + 1
  // Resolve roots first regardless of model output order.
  for (const draft of [
    ...drafts.filter((d) => !d.parent_title),
    ...drafts.filter((d) => d.parent_title),
  ]) {
    const key = keyFor(draft.title, draft.parent_title)
    const parentId = draft.parent_title ? roots.get(normalize(draft.parent_title)) : null
    if (draft.parent_title && !parentId) continue
    const entry = ledger[key]
    // A recorded identity with no row is an intentional removal, not a new suggestion.
    if (entry && !byId.has(entry.id)) continue
    const matches = byKey.get(key) ?? []
    const previous = entry ? byId.get(entry.id) : matches.length === 1 ? matches[0] : undefined
    if (!entry && (matches.length > 1 || (previous && claimed.has(previous.id)))) {
      if (previous) {
        const title = normalize(draft.title)
        if (!draft.parent_title) roots.set(title, previous.id)
        if (!resolvedTitles.has(title)) resolvedTitles.set(title, previous.id)
      }
      continue
    }

    const proposed = baseline(draft)
    if (!previous && existing.length + newCount >= maxStreams) continue
    const id = previous?.id ?? createId()
    const title = normalize(draft.title)
    if (!draft.parent_title) roots.set(title, id)
    if (!resolvedTitles.has(title)) resolvedTitles.set(title, id)
    if (previous && !entry?.baseline) {
      // Unknown provenance: do not infer which values the user owns.
      ledger[key] = { id }
      claimed.add(id)
      continue
    }

    const overrides = new Set(entry?.overrides)
    if (previous && entry?.baseline) {
      for (const field of analysisFields) {
        if (previous[field] !== entry.baseline[field]) overrides.add(field)
      }
    }
    const effective = { ...proposed }
    if (previous) {
      for (const field of overrides) Object.assign(effective, { [field]: previous[field] })
    }
    ledger[key] = { id, baseline: proposed, overrides: [...overrides] }
    claimed.add(id)
    if (!previous) newCount++
    pending.push(
      previous
        ? { ...previous, ...effective }
        : {
            ...effective,
            id,
            parent_stream_id: parentId ?? null,
            selected: firstAnalysis,
            included_in_plan: firstAnalysis,
            sort_order: sort++,
          }
    )
  }
  return {
    updates: pending,
    recommendedId:
      resolvedTitles.get(normalize(recommendedTitle)) ?? roots.values().next().value ?? null,
    ledger,
    newCount,
  }
}

/** Record edits when saved, even when a later analysis happens to propose the same value. */
export function recordStreamOverrides(
  snapshot: Record<string, unknown> | null,
  before: RsStream[],
  after: Array<Pick<RsStream, 'id'> & Partial<Baseline>>,
  removed: string[] = []
): Record<string, unknown> | null {
  const original = snapshot?.[RECONCILE_KEY] as Ledger | undefined
  if (!original && !removed.length) return snapshot
  const ledger = { ...original }
  const byId = new Map(before.map((s) => [s.id, s]))
  const changed = new Map(after.map((s) => [s.id, s]))
  for (const [key, entry] of Object.entries(ledger)) {
    const old = byId.get(entry.id)
    const next = changed.get(entry.id)
    if (!entry.baseline || !old || !next) continue
    const overrides = new Set(entry.overrides)
    for (const field of analysisFields) {
      if (next[field] !== undefined && next[field] !== old[field]) overrides.add(field)
    }
    ledger[key] = { ...entry, overrides: [...overrides] }
  }
  for (const id of removed) {
    const stream = byId.get(id)
    if (!stream) continue
    const key = keyFor(stream.title, byId.get(stream.parent_stream_id ?? '')?.title ?? null)
    ledger[key] ??= { id }
  }
  return { ...snapshot, [RECONCILE_KEY]: ledger }
}
