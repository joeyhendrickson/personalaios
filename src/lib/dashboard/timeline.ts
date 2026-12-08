import { isProjectCompleted, isTaskCompleted } from '@/lib/life-coach/partition-user-data'
import { formatCompactDate } from '@/lib/dashboard/glance'

export type TimelineItemKind = 'task' | 'project'

export type TimelineItem = {
  id: string
  title: string
  dateIso: string
  dateLabel: string
  kind: TimelineItemKind
  priority: 'high' | 'medium' | 'low'
  overdue: boolean
}

export type TimelineBuildOptions = {
  now?: Date
  /** Include items with due dates before today (marked overdue) */
  includeOverdue?: boolean
  horizonDays?: number
  limit?: number
}

function priorityRank(p: unknown): number {
  const value = typeof p === 'string' ? p.toLowerCase() : 'medium'
  if (value === 'high') return 0
  if (value === 'low') return 2
  return 1
}

function normalizePriority(p: unknown): 'high' | 'medium' | 'low' {
  const value = typeof p === 'string' ? p.toLowerCase() : 'medium'
  if (value === 'high' || value === 'low') return value
  return 'medium'
}

function dateKey(row: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = row[key]
    if (typeof value === 'string' && value.trim()) return value.slice(0, 10)
  }
  return null
}

export function buildUpcomingTimeline(
  tasks: Array<Record<string, unknown>>,
  projects: Array<Record<string, unknown>>,
  options: TimelineBuildOptions = {}
): TimelineItem[] {
  const now = options.now ?? new Date()
  const today = now.toISOString().slice(0, 10)
  const horizonDays = options.horizonDays ?? 90
  const limit = options.limit ?? 24
  const includeOverdue = options.includeOverdue ?? true

  const horizon = new Date(`${today}T12:00:00Z`)
  horizon.setUTCDate(horizon.getUTCDate() + horizonDays)
  const horizonIso = horizon.toISOString().slice(0, 10)

  const rows: TimelineItem[] = []

  for (const task of tasks) {
    if (isTaskCompleted(task)) continue
    const dateIso = dateKey(task, ['due_date'])
    if (!dateIso) continue
    if (!includeOverdue && dateIso < today) continue
    if (dateIso > horizonIso) continue
    rows.push({
      id: String(task.id || `task-${rows.length}`),
      title: String(task.title || 'Untitled task'),
      dateIso,
      dateLabel: formatCompactDate(dateIso),
      kind: 'task',
      priority: normalizePriority(task.priority),
      overdue: dateIso < today,
    })
  }

  for (const project of projects) {
    if (isProjectCompleted(project)) continue
    const dateIso = dateKey(project, ['deadline', 'target_date'])
    if (!dateIso) continue
    if (!includeOverdue && dateIso < today) continue
    if (dateIso > horizonIso) continue
    rows.push({
      id: String(project.id || `project-${rows.length}`),
      title: String(project.title || 'Untitled project'),
      dateIso,
      dateLabel: formatCompactDate(dateIso),
      kind: 'project',
      priority: normalizePriority(project.priority),
      overdue: dateIso < today,
    })
  }

  return rows
    .sort((a, b) => {
      const byDate = a.dateIso.localeCompare(b.dateIso)
      if (byDate !== 0) return byDate
      const byPriority = priorityRank(a.priority) - priorityRank(b.priority)
      if (byPriority !== 0) return byPriority
      if (a.kind !== b.kind) return a.kind === 'task' ? -1 : 1
      return a.title.localeCompare(b.title)
    })
    .slice(0, limit)
}

export function countOpenTasksMissingDueDate(tasks: Array<Record<string, unknown>>): {
  total: number
  highPriorityTitles: string[]
} {
  const open = tasks.filter((t) => !isTaskCompleted(t))
  const missing = open.filter((t) => !dateKey(t, ['due_date']))
  const high = missing
    .filter((t) => priorityRank(t.priority) === 0)
    .slice(0, 8)
    .map((t) => String(t.title || 'Untitled'))
  return { total: missing.length, highPriorityTitles: high }
}
