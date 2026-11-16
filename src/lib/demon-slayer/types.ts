export const DS_STEPS = [
  'welcome',
  'gap_map',
  'trigger_chain',
  'sabotage_decode',
  'vision_recall',
  'loop_router',
  'recommit',
  'complete',
] as const

export type DsStep = (typeof DS_STEPS)[number]

/** LifeStacks suggests Demon Slayer when inactive at least this many days */
export const DEMON_SLAYER_INACTIVITY_DAYS = 5

export const GAP_BEHAVIOR_IDS = [
  'avoidance',
  'substances',
  'screens',
  'oversleep',
  'conflict',
  'overwhelm',
  'rumination',
  'isolation',
  'other',
] as const

export type GapBehaviorId = (typeof GAP_BEHAVIOR_IDS)[number]

export type DsPhaseData = {
  gap_behaviors: GapBehaviorId[]
  gap_notes: string
  trigger_event: string
  trigger_emotion: string
  replacement_behavior: string
  short_term_relief: string
  long_term_cost: string
  protected_fear: string
  sabotage_insight: string
  vision_refreshed: string
  recommit_habit_id: string | null
  recommit_habit_title: string
  recommit_action_title: string
  created_task_id: string | null
  seed_fear_for_fta: string
}

export type DsNamedItem = {
  title: string
  note?: string | null
  href?: string | null
}

export type DsContextSnapshot = {
  days_since_last_activity: number
  eligible: boolean
  eligibility_reason: string
  vision: string | null
  points_this_week: number
  points_last_week: number
  points_peak_week: number
  week_delta: number
  great_day_habits: DsNamedItem[]
  recent_wins: DsNamedItem[]
  active_goals: DsNamedItem[]
  neglected: DsNamedItem[]
  installed_modules: string[]
  avg_rumination: number | null
  last_sober_check_in_days: number | null
}

export type DsRecommendation = {
  module_id:
    | 'narrative-integration'
    | 'dream-catcher'
    | 'fears-to-action'
    | 'sobriety-tracker'
    | 'focus-enhancer'
    | 'gratitude-journal'
  title: string
  reason: string
  href: string
  priority: number
}

export type DsValueSummary = {
  minutes_spent: number
  days_inactive: number
  recommendations_count: number
  task_created: boolean
  gap_behaviors_count: number
}

export type DsSession = {
  id: string
  user_id: string
  status: DsStep
  days_inactive_at_start: number | null
  context_snapshot: DsContextSnapshot
  phase_data: DsPhaseData
  recommendations: DsRecommendation[]
  conclusion: string | null
  value_summary: DsValueSummary | null
  started_at: string
  completed_at: string | null
  minutes_spent: number | null
  created_at: string
  updated_at: string
}

export type DsHabitOption = {
  id: string
  title: string
}

export type DsSessionListItem = {
  id: string
  status: DsStep
  started_at: string
  completed_at: string | null
  updated_at: string
  preview: string
  days_inactive_at_start: number | null
}
