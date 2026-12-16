import { hashSessionInput } from '@/lib/ai/session-cache'
import type { RsExercisePayload, RsSession, RsStream } from './types'
import type { RsSessionFields } from './persist'

type StreamPatch = Partial<RsStream> & { id: string }

// PostgreSQL JSONB does not preserve the insertion order of object keys.
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_, item: unknown) =>
    item !== null && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
      : item
  )
}

const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id)
const roadmapInputs = (streams: RsStream[]) =>
  [...streams]
    .filter((s) => s.selected)
    .sort(byId)
    .map((s) => [
      s.id,
      s.title,
      s.parent_stream_id,
      s.estimated_months,
      s.estimated_monthly_revenue_usd,
      s.difficulty,
      s.probability,
      s.value_score,
    ])
const planInputs = (streams: RsStream[]) =>
  [...streams]
    .filter((s) => s.included_in_plan)
    .sort(byId)
    .map((s) => [
      s.id,
      s.title,
      s.description,
      s.kind,
      s.parent_stream_id,
      s.estimated_months,
      s.estimated_monthly_revenue_usd,
      s.difficulty,
      s.probability,
      s.value_score,
      s.action_plan,
    ])

export function detailedPlanInput(session: RsSession, streams: RsStream[]) {
  return hashSessionInput([
    'rs-detailed-plan-v2',
    session.id,
    session.stream_text,
    session.goal_revenue_usd,
    session.goal_months,
    stableJson(session.roadmap),
    stableJson(planInputs(streams)),
  ])
}

export function currentDetailedPlan({ session, streams }: RsExercisePayload) {
  const plan = session.detailed_plan
  const included = new Set(streams.filter((s) => s.included_in_plan).map((s) => s.id))
  if (
    !plan?.input_hash ||
    plan.input_hash !== detailedPlanInput(session, streams) ||
    !included.size ||
    !plan.actions.length ||
    !plan.actions.every((a) => included.has(a.stream_id))
  )
    return null
  return plan
}

/** Project the atomic write, clearing only downstream work whose inputs actually changed. */
export function reconcilePlanningState(
  exercise: RsExercisePayload,
  fields: RsSessionFields,
  updates: StreamPatch[] = [],
  removedIds: string[] = []
) {
  const nextFields = { ...fields }
  const session = { ...exercise.session, ...fields }
  const input = new Map(updates.map((s) => [s.id, s]))
  const result = exercise.streams
    .filter((s) => !removedIds.includes(s.id))
    .map((old) => {
      const stream = { ...old, ...input.get(old.id) }
      if (removedIds.includes(stream.parent_stream_id ?? '')) stream.parent_stream_id = null
      // Keep saved work when navigating or repeating analysis with unchanged inputs.
      if (
        old.action_plan &&
        (old.title !== stream.title ||
          old.description !== stream.description ||
          old.difficulty !== stream.difficulty ||
          exercise.session.stream_text !== session.stream_text)
      ) {
        input.set(old.id, { ...input.get(old.id), id: old.id, action_plan: null })
        stream.action_plan = null
      }
      return stream
    })
  const existing = new Set(exercise.streams.map((s) => s.id))
  // Additions supply the editable fields. Their other columns are initialized by SQL.
  for (const stream of updates) {
    if (!existing.has(stream.id)) result.push({ action_plan: null, ...stream } as RsStream)
  }
  const goalsChanged =
    session.goal_revenue_usd !== exercise.session.goal_revenue_usd ||
    session.goal_months !== exercise.session.goal_months
  const roadmapInputsChanged =
    goalsChanged ||
    exercise.session.stream_text !== session.stream_text ||
    stableJson(roadmapInputs(result)) !== stableJson(roadmapInputs(exercise.streams))
  if (roadmapInputsChanged && fields.roadmap === undefined) nextFields.roadmap = null
  const nextSession = { ...session, ...nextFields }
  if (
    detailedPlanInput(nextSession, result) !== detailedPlanInput(exercise.session, exercise.streams)
  ) {
    nextFields.detailed_plan = null
  }
  return { fields: nextFields, updates: [...input.values()] }
}

export function matchesStreamIds(ids: string[] | undefined, streams: RsStream[]) {
  if (!ids) return true
  const distinct = new Set(ids)
  return (
    distinct.size === ids.length &&
    distinct.size === streams.length &&
    streams.every((s) => distinct.has(s.id))
  )
}
