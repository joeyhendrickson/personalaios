import { describe, expect, it } from 'vitest'
import { currentDetailedPlan, detailedPlanInput, reconcilePlanningState } from './planning-state'
import { reconcileAnalysis, recordStreamOverrides, RECONCILE_KEY } from './reconcile'
import { buildRevenueRoadmap } from './roadmap'
import type { AnalyzeStreamDraft, RsSession, RsStream } from './types'

const draft = (title: string, fields: Partial<AnalyzeStreamDraft> = {}): AnalyzeStreamDraft => ({
  title,
  description: 'Offer',
  kind: 'service',
  source: 'user',
  parent_title: null,
  difficulty: 4,
  probability: 7,
  value_score: 7,
  estimated_months: 1,
  estimated_monthly_revenue_usd: 1000,
  rationale: 'Estimate',
  ...fields,
})
const stream = (id: string, title: string, fields: Partial<RsStream> = {}): RsStream => ({
  ...draft(title),
  id,
  session_id: 'session',
  parent_stream_id: null,
  selected: true,
  included_in_plan: true,
  sort_order: 0,
  gantt_start_week: null,
  gantt_duration_weeks: null,
  action_plan: null,
  created_goal_id: null,
  created_project_id: null,
  ...fields,
})
const session: RsSession = {
  id: 'session',
  revision: 1,
  user_id: 'owner',
  status: 'plan',
  stream_text: 'Saved write-up',
  goal_revenue_usd: 1000,
  goal_months: 2,
  recommended_stream_id: null,
  roadmap: null,
  detailed_plan: null,
  plan_committed_at: null,
  conclusion: null,
  value_summary: null,
  context_snapshot: null,
  started_at: '',
  completed_at: null,
  minutes_spent: null,
  created_at: '',
  updated_at: '',
}

describe('analysis reconciliation', () => {
  it('updates untouched suggestions, keeps renamed rows and choices, and appends new ideas off', () => {
    let id = 0
    const uuid = () => `id-${++id}`
    const first = reconcileAnalysis(
      [],
      [
        draft('Workshop follow-up', {
          kind: 'branch',
          source: 'ai_branch',
          parent_title: 'Workshop',
        }),
        draft('Workshop'),
      ],
      'Workshop follow-up',
      null,
      uuid
    )
    const initial = first.updates.map((s) => stream(s.id, s.title, s))
    const root = initial.find((s) => !s.parent_stream_id)!
    const branch = initial.find((s) => s.parent_stream_id)!
    expect(branch.parent_stream_id).toBe(root.id)
    expect(first.recommendedId).toBe(branch.id)
    const edited = {
      ...root,
      title: 'My workshop',
      probability: 9,
      selected: false,
      included_in_plan: false,
      created_project_id: 'linked-project',
    }
    const snapshot = recordStreamOverrides({ [RECONCILE_KEY]: first.ledger }, initial, [edited])
    const again = reconcileAnalysis(
      [edited, branch, stream('manual', 'My manual idea')],
      [
        draft('workshop', { probability: 8, estimated_monthly_revenue_usd: 2000 }),
        draft('Workshop follow-up', {
          kind: 'branch',
          source: 'ai_branch',
          parent_title: 'Workshop',
        }),
        draft('New idea'),
      ],
      'Workshop',
      snapshot,
      uuid
    )
    expect(again.recommendedId).toBe(root.id)
    expect(again.newCount).toBe(1)
    expect(again.updates).toContainEqual(
      expect.objectContaining({
        id: root.id,
        title: 'My workshop',
        probability: 9,
        selected: false,
        included_in_plan: false,
        estimated_monthly_revenue_usd: 2000,
        created_project_id: 'linked-project',
      })
    )
    expect(again.updates).toContainEqual(
      expect.objectContaining({
        id: branch.id,
        parent_stream_id: root.id,
      })
    )
    expect(again.updates).toContainEqual(
      expect.objectContaining({
        title: 'New idea',
        selected: false,
        included_in_plan: false,
      })
    )
    expect(again.updates).not.toContainEqual(expect.objectContaining({ id: 'manual' }))
  })

  it('does not overwrite ambiguous legacy values or restore an explicitly removed idea', () => {
    const legacy = stream('legacy', 'Workshop', { probability: 2 })
    const removed = stream('gone', 'Private coaching')
    const snapshot = recordStreamOverrides(null, [legacy, removed], [], ['gone'])
    const reconciled = reconcileAnalysis(
      [legacy],
      [draft('Workshop'), draft(removed.title)],
      'Workshop',
      snapshot,
      () => {
        throw new Error('Should not allocate another ID')
      }
    )
    expect(reconciled.recommendedId).toBe(legacy.id)
    expect(reconciled.updates).toEqual([])
  })
})

describe('deterministic scenario projections', () => {
  it('compares the same set, respects dependencies, and avoids pretending unknowns earn revenue', () => {
    const parent = stream('a', 'Build platform', {
      estimated_months: 3,
      estimated_monthly_revenue_usd: null,
    })
    const branch = stream('b', 'High upside add-on', {
      estimated_months: 0,
      estimated_monthly_revenue_usd: 9000,
      parent_stream_id: 'a',
    })
    const income = stream('c', 'Fast offer', {
      estimated_months: 0,
      estimated_monthly_revenue_usd: 433,
    })
    const fastest = buildRevenueRoadmap([parent, branch, income], 300, 1, 'fastest')
    const upside = buildRevenueRoadmap([income, branch, parent], 300, 1, 'upside')
    expect(fastest.segments.map((seg) => seg.stream_id)).toEqual(['c', 'a', 'b'])
    expect(upside.segments.map((seg) => seg.stream_id)).toEqual(['a', 'b', 'c'])
    expect(fastest.first_revenue_week).toBe(1)
    expect(fastest.projected_cumulative_revenue_usd).toEqual([99.92, 199.85, 299.77, 399.69])
    expect(fastest.target_week).toBe(4)
    expect(fastest.meets_time_goal).toBe(false)
    expect(fastest.missing_estimates).toBe(1)
    expect(upside.projected_cumulative_revenue_usd).toEqual([0, 0, 0, 0])
    expect(upside.meets_revenue_goal).toBe(false)
    expect(buildRevenueRoadmap([branch, income, parent], 300, 1, 'fastest')).toEqual(fastest)
  })

  it('can overlap independent setups without starting a branch before its parent', () => {
    const parent = stream('a', 'Foundation')
    const branch = stream('b', 'Extension', {
      parent_stream_id: 'a',
      estimated_monthly_revenue_usd: 9000,
    })
    const independent = stream('c', 'Consulting')
    const streams = [parent, branch, independent]
    const parallel = buildRevenueRoadmap(streams, null, 2, 'upside', 2)
    const serial = buildRevenueRoadmap(streams, null, 2, 'upside')

    expect(parallel.segments.map((seg) => [seg.stream_id, seg.start_week])).toEqual([
      ['a', 0],
      ['b', 4],
      ['c', 0],
    ])
    expect(parallel.meets_time_goal).toBe(true)
    expect(serial.meets_time_goal).toBe(false)
    expect(parallel.projected_cumulative_revenue_usd.at(-1)).toBeGreaterThan(
      serial.projected_cumulative_revenue_usd.at(-1)!
    )
  })
})

describe('planning state', () => {
  const selected = stream('one', 'Workshop')
  const roadmap = buildRevenueRoadmap([selected], 1000, 2, 'best-fit')
  const planned = { ...session, roadmap }
  const plan = {
    title: 'Plan',
    executive_summary: 'Summary',
    generated_at: 'today',
    input_hash: detailedPlanInput(planned, [selected]),
    actions: [
      { stream_id: selected.id, title: 'Test', description: 'Try the workshop', due_week: 1 },
    ],
  }
  const exercise = { session: { ...planned, detailed_plan: plan }, streams: [selected] }

  it('keeps artifacts on navigation and unrelated additions, but invalidates changed inputs', () => {
    expect(reconcilePlanningState(exercise, { status: 'write' }).fields).toEqual({
      status: 'write',
    })
    expect(
      reconcilePlanningState(exercise, {}, [
        stream('extra', 'Unselected', { selected: false, included_in_plan: false }),
      ]).fields
    ).toEqual({})
    expect(
      reconcilePlanningState(exercise, {}, [{ id: 'one', included_in_plan: false }]).fields
    ).toEqual({ detailed_plan: null })
    expect(
      reconcilePlanningState(exercise, {}, [{ id: 'one', estimated_months: 3 }]).fields
    ).toEqual({ roadmap: null, detailed_plan: null })
  })

  it('allows export after a JSONB round trip; rejects stale estimates, IDs, and legacy artifacts', () => {
    expect(currentDetailedPlan(exercise)).toEqual(plan)
    const reordered = Object.fromEntries(Object.entries(roadmap).reverse()) as typeof roadmap
    expect(
      currentDetailedPlan({ ...exercise, session: { ...exercise.session, roadmap: reordered } })
    ).toEqual(plan)
    expect(
      currentDetailedPlan({ ...exercise, streams: [{ ...selected, description: 'Edited' }] })
    ).toBeNull()
    expect(currentDetailedPlan({ ...exercise, streams: [] })).toBeNull()
    expect(
      currentDetailedPlan({
        ...exercise,
        session: { ...exercise.session, detailed_plan: { ...plan, input_hash: undefined } },
      })
    ).toBeNull()
  })
})
