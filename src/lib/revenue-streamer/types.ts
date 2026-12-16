export const RS_STEPS = ['write', 'streams', 'goals', 'plan', 'complete'] as const

export type RsStep = (typeof RS_STEPS)[number]

export type RsStreamKind = 'product' | 'service' | 'existing' | 'branch'
export type RsStreamSource = 'user' | 'ai_branch'

export type RsPlanStep = {
  title: string
  description: string
  effort_days: number
}

export type RsStreamActionPlan = {
  summary: string
  steps: RsPlanStep[]
  barriers: string[]
  leverage: string[]
}

export type RsRoadmapSegment = {
  stream_id: string
  start_week: number
  duration_weeks: number
  parallel_group: number
}

export const RS_SCENARIOS = ['fastest', 'upside', 'best-fit'] as const
export type RsScenario = (typeof RS_SCENARIOS)[number]

export type RsRoadmap = {
  segments: RsRoadmapSegment[]
  projected_cumulative_revenue_usd: number[]
  notes: string
  meets_revenue_goal: boolean
  meets_time_goal: boolean
  scenario?: RsScenario
  parallel_setups?: 1 | 2
  first_revenue_week?: number | null
  target_week?: number | null
  missing_estimates?: number
}

export type RsPlanAction = {
  title: string
  description: string
  due_week: number
  stream_id: string
}

export type RsDetailedPlan = {
  title: string
  executive_summary: string
  actions: RsPlanAction[]
  generated_at: string
  input_hash?: string
}

export type RsValueSummary = {
  streams_count: number
  selected_count: number
  goals_created: number
  projects_created: number
  tasks_created: number
  minutes_spent: number
}

export type RsSession = {
  id: string
  revision: number
  user_id: string
  status: RsStep
  stream_text: string
  goal_revenue_usd: number | null
  goal_months: number | null
  recommended_stream_id: string | null
  roadmap: RsRoadmap | null
  detailed_plan: RsDetailedPlan | null
  plan_committed_at: string | null
  conclusion: string | null
  value_summary: RsValueSummary | null
  context_snapshot: Record<string, unknown> | null
  started_at: string
  completed_at: string | null
  minutes_spent: number | null
  created_at: string
  updated_at: string
}

export type RsStream = {
  id: string
  session_id: string
  title: string
  description: string
  kind: RsStreamKind
  source: RsStreamSource
  parent_stream_id: string | null
  difficulty: number
  probability: number
  value_score: number
  estimated_months: number | null
  estimated_monthly_revenue_usd: number | null
  rationale: string
  action_plan: RsStreamActionPlan | null
  selected: boolean
  included_in_plan: boolean
  sort_order: number
  gantt_start_week: number | null
  gantt_duration_weeks: number | null
  created_goal_id: string | null
  created_project_id: string | null
}

export type RsSessionListItem = {
  id: string
  status: RsStep
  started_at: string
  completed_at: string | null
  updated_at: string
  minutes_spent: number | null
  streams_count: number
  preview: string
}

export type RsExercisePayload = {
  session: RsSession
  streams: RsStream[]
}

export type AnalyzeStreamDraft = {
  title: string
  description: string
  kind: RsStreamKind
  source: RsStreamSource
  parent_title: string | null
  difficulty: number
  probability: number
  value_score: number
  estimated_months: number
  estimated_monthly_revenue_usd: number
  rationale: string
  cluster?: string | null
  priority_rank?: number | null
}

export type RsLifeContext = {
  goals: {
    id: string
    title: string
    goal_type: string
    target_value?: number | null
    target_unit?: string | null
  }[]
  projects: { id: string; title: string; category: string | null }[]
  skills: string[]
  strengths: string[]
  profile_snippet: string
}
