import { describe, expect, it } from 'vitest'
import { buildUpcomingTimeline, countOpenTasksMissingDueDate } from './timeline'

const TODAY = '2026-11-22'

describe('buildUpcomingTimeline', () => {
  it('sorts by date then priority (high first)', () => {
    const items = buildUpcomingTimeline(
      [
        {
          id: 't2',
          title: 'Low later',
          status: 'pending',
          due_date: '2026-11-25',
          priority: 'low',
        },
        {
          id: 't1',
          title: 'High same day',
          status: 'pending',
          due_date: '2026-11-24',
          priority: 'high',
        },
        {
          id: 't3',
          title: 'Med same day',
          status: 'pending',
          due_date: '2026-11-24',
          priority: 'medium',
        },
      ],
      [],
      { now: new Date(`${TODAY}T12:00:00Z`) }
    )
    expect(items.map((i) => i.id)).toEqual(['t1', 't3', 't2'])
  })

  it('includes project milestone deadlines', () => {
    const items = buildUpcomingTimeline(
      [],
      [
        {
          id: 'p1',
          title: 'Launch',
          is_completed: false,
          deadline: '2026-12-01',
          priority: 'high',
        },
      ],
      { now: new Date(`${TODAY}T12:00:00Z`) }
    )
    expect(items).toHaveLength(1)
    expect(items[0]?.kind).toBe('project')
  })

  it('marks overdue tasks', () => {
    const items = buildUpcomingTimeline(
      [{ id: 't1', title: 'Late', status: 'pending', due_date: '2026-11-20' }],
      [],
      { now: new Date(`${TODAY}T12:00:00Z`) }
    )
    expect(items[0]?.overdue).toBe(true)
  })
})

describe('countOpenTasksMissingDueDate', () => {
  it('counts open tasks without due_date', () => {
    const result = countOpenTasksMissingDueDate([
      { title: 'A', status: 'pending', priority: 'high' },
      { title: 'B', status: 'pending', due_date: '2026-11-30' },
      { title: 'C', status: 'completed', priority: 'high' },
    ])
    expect(result.total).toBe(1)
    expect(result.highPriorityTitles).toEqual(['A'])
  })
})
