export const FTA_STEPS = [
  'inventory',
  'worst',
  'best',
  'actions',
  'prioritize',
  'convert',
  'complete',
] as const

export type FtaStep = (typeof FTA_STEPS)[number]

export type FtaActionKind = 'task' | 'project' | 'fire' | 'skip'
export type FtaAlignmentType = 'aligns' | 'gap' | 'unrelated'

export type FtaFear = {
  id: string
  session_id: string
  title: string
  severity: number
  worst_case: string
  best_case: string
  existing_coping: string
  sort_order: number
}

export type FtaAction = {
  id: string
  fear_id: string
  session_id: string
  title: string
  notes: string
  kind: FtaActionKind
  negative_impact: number
  positive_impact: number
  priority_score: number
  sort_order: number
  aligned_goal_id: string | null
  aligned_goal_title: string | null
  alignment_type: FtaAlignmentType
  alignment_note: string
  existing_project_id: string | null
  existing_project_title: string | null
  suggested_project_title: string | null
  accepted: boolean
  created_task_id: string | null
  created_project_id: string | null
}

export type FtaValueSummary = {
  minutes_spent: number
  fears_count: number
  actions_count: number
  tasks_added: number
  projects_created: number
  fires_added: number
  aligned_count: number
  gap_count: number
}

export type FtaSession = {
  id: string
  user_id: string
  status: FtaStep
  started_at: string
  completed_at: string | null
  minutes_spent: number | null
  conclusion: string | null
  value_summary: FtaValueSummary | null
  created_at: string
  updated_at: string
}

export type FtaSessionListItem = {
  id: string
  status: FtaStep
  started_at: string
  completed_at: string | null
  updated_at: string
  minutes_spent: number | null
  fears_count: number
  actions_count: number
  preview: string
}

export type FtaLifeContextGoal = {
  id: string
  title: string
  goal_type: string
  status: string
}

export type FtaLifeContextProject = {
  id: string
  title: string
  category: string | null
}

export type FtaExercisePayload = {
  session: FtaSession
  fears: FtaFear[]
  actions: FtaAction[]
}

export type FtaSuggestion = {
  action_id: string
  kind: FtaActionKind
  existing_project_id: string | null
  existing_project_title: string | null
  suggested_project_title: string | null
  alignment_type: FtaAlignmentType
  aligned_goal_id: string | null
  aligned_goal_title: string | null
  alignment_note: string
}
