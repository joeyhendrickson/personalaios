import assert from 'node:assert/strict'
import { test } from 'vitest'
import { dashboardCommitIntent } from './dashboard-commit-intent'
import { reviewAssessmentKey } from './plan-review'
import { restoreDreamCatcherPhase } from './streamlined-phases'

const plan = {
  summary: 'A plan',
  items: [
    {
      type: 'create_goal',
      title: 'Run a 5K',
      goal_type: 'monthly',
      target_value: 1,
      target_unit: 'race',
      priority_level: 3,
    },
  ],
}

const dream = { source: undefined, assessmentSource: 'dream_catcher' }

test('a Dream Catcher commit requires explicit agreement and preserves the reviewed plan', () => {
  assert.deepEqual(dashboardCommitIntent({ ...dream, confirmed: undefined, plan }), {
    kind: 'reject',
  })
  assert.deepEqual(dashboardCommitIntent({ ...dream, confirmed: 'true', plan }), { kind: 'reject' })
  assert.deepEqual(dashboardCommitIntent({ ...dream, confirmed: true, plan }), {
    kind: 'reviewed',
    plan,
  })
  assert.deepEqual(dashboardCommitIntent({ ...dream, confirmed: true, plan: undefined }), {
    kind: 'reject',
  })
  assert.deepEqual(dashboardCommitIntent({ ...dream, confirmed: true, plan: { items: [] } }), {
    kind: 'reject',
  })
})

test('only the existing Fear Catcher request can commit without a reviewed plan', () => {
  const legacy = {
    source: 'fear_catcher',
    assessmentSource: 'fear_catcher',
    confirmed: undefined,
    plan: undefined,
  }
  assert.deepEqual(dashboardCommitIntent(legacy), { kind: 'legacy_fear_catcher' })
  assert.deepEqual(dashboardCommitIntent({ ...legacy, assessmentSource: undefined }), {
    kind: 'reject',
  })
  assert.deepEqual(dashboardCommitIntent({ ...legacy, confirmed: false }), { kind: 'reject' })
  assert.deepEqual(dashboardCommitIntent({ ...legacy, plan }), { kind: 'reject' })
})

test('edits invalidate a review, but a late vision illustration does not', () => {
  const assessment = { goals_generated: [{ goal: 'Run a 5K' }], vision_statement: 'Run outdoors' }
  assert.equal(
    reviewAssessmentKey(assessment),
    reviewAssessmentKey({
      ...assessment,
      vision_image_url: '/image.png',
      vision_image_source: 'Run outdoors',
    })
  )
  assert.notEqual(
    reviewAssessmentKey(assessment),
    reviewAssessmentKey({ ...assessment, goals_generated: [{ goal: 'Walk a 5K' }] })
  )
  assert.notEqual(
    reviewAssessmentKey(assessment),
    reviewAssessmentKey({ ...assessment, vision_statement: 'Run indoors' })
  )
})

test('old sessions without a known phase can still resume or review their goals', () => {
  assert.equal(restoreDreamCatcherPhase(undefined, true), 'confirm')
  assert.equal(restoreDreamCatcherPhase(undefined, false), 'intake')
  assert.equal(restoreDreamCatcherPhase('review', true), 'confirm')
  assert.equal(restoreDreamCatcherPhase('executive-skills', false), 'intake')
  assert.equal(restoreDreamCatcherPhase('projects', true), 'projects')
})
