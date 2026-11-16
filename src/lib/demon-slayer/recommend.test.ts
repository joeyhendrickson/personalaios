import { describe, expect, it } from 'vitest'
import { buildDemonSlayerRecommendations } from './recommend'
import type { DsContextSnapshot, DsPhaseData } from './types'

const baseCtx = (): DsContextSnapshot => ({
  days_since_last_activity: 12,
  eligible: true,
  eligibility_reason: '',
  vision: null,
  points_this_week: 0,
  points_last_week: 40,
  points_peak_week: 80,
  week_delta: -40,
  great_day_habits: [],
  recent_wins: [],
  active_goals: [],
  neglected: [],
  installed_modules: ['narrative-integration', 'dream-catcher', 'fears-to-action'],
  avg_rumination: null,
  last_sober_check_in_days: null,
})

const basePhase = (): DsPhaseData => ({
  gap_behaviors: [],
  gap_notes: '',
  trigger_event: '',
  trigger_emotion: '',
  replacement_behavior: '',
  short_term_relief: '',
  long_term_cost: '',
  protected_fear: '',
  sabotage_insight: '',
  vision_refreshed: '',
  recommit_habit_id: null,
  recommit_habit_title: '',
  recommit_action_title: '',
  created_task_id: null,
  seed_fear_for_fta: '',
})

describe('buildDemonSlayerRecommendations', () => {
  it('routes rumination to I Am Present when gap includes rumination', () => {
    const recs = buildDemonSlayerRecommendations(baseCtx(), {
      ...basePhase(),
      gap_behaviors: ['rumination'],
    })
    expect(recs.some((r) => r.module_id === 'narrative-integration')).toBe(true)
  })

  it('suggests Dream Catcher when vision is missing', () => {
    const recs = buildDemonSlayerRecommendations(baseCtx(), basePhase())
    expect(recs.some((r) => r.module_id === 'dream-catcher')).toBe(true)
  })

  it('suggests Fears to Action when protected fear is set', () => {
    const recs = buildDemonSlayerRecommendations(baseCtx(), {
      ...basePhase(),
      protected_fear: 'Being seen as a failure',
    })
    expect(recs.some((r) => r.module_id === 'fears-to-action')).toBe(true)
  })
})
