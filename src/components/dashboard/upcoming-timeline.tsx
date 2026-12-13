'use client'

import { useCallback, useEffect, useState } from 'react'
import { CalendarRange, Flag, ListTodo } from 'lucide-react'
import { useLanguage } from '@/contexts/language-context'
import type { TimelineItem } from '@/lib/dashboard/timeline'
import { cn } from '@/lib/utils'

type TimelineResponse = {
  items: TimelineItem[]
  missingDueDates: number
  highPriorityWithoutDueDate: string[]
}

export function UpcomingTimeline() {
  const { t } = useLanguage()
  const [data, setData] = useState<TimelineResponse | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent === true
    if (!silent) setLoading(true)
    try {
      const res = await fetch('/api/dashboard/timeline', { credentials: 'same-origin' })
      if (!res.ok) {
        setData(null)
        return
      }
      setData((await res.json()) as TimelineResponse)
    } catch {
      setData(null)
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    const refresh = () => void load({ silent: true })
    window.addEventListener('dashboard-refreshed', refresh)
    window.addEventListener('dashboard-data-loaded', refresh)
    window.addEventListener('tasks-refreshed', refresh)
    return () => {
      window.removeEventListener('dashboard-refreshed', refresh)
      window.removeEventListener('dashboard-data-loaded', refresh)
      window.removeEventListener('tasks-refreshed', refresh)
    }
  }, [load])

  const scrollToTasks = () => {
    if (typeof window === 'undefined') return
    window.location.hash = 'tasks'
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  }

  return (
    <section className="px-4 pb-2 pt-2 sm:px-8" aria-labelledby="upcoming-timeline-heading">
      <div className="rounded-2xl border border-gray-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-sm sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarRange className="h-5 w-5 text-blue-600" aria-hidden />
            <h2 id="upcoming-timeline-heading" className="text-base font-semibold text-gray-900">
              {t('timeline.heading')}
            </h2>
          </div>
          {data && data.missingDueDates > 0 ? (
            <p className="text-xs text-amber-800">
              {t('timeline.missingDueDates', { count: data.missingDueDates })}
            </p>
          ) : null}
        </div>

        {loading ? (
          <p className="text-sm text-gray-500">{t('common.loading')}</p>
        ) : !data?.items.length ? (
          <p className="text-sm text-gray-600">
            {t('timeline.empty')}{' '}
            <button
              type="button"
              onClick={scrollToTasks}
              className="font-medium text-blue-600 underline-offset-2 hover:underline"
            >
              {t('timeline.addDatesCta')}
            </button>
          </p>
        ) : (
          <ol className="divide-y divide-gray-100">
            {data.items.map((item) => (
              <li
                key={`${item.kind}-${item.id}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {item.kind === 'task' ? (
                    <ListTodo className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
                  ) : (
                    <Flag className="h-4 w-4 shrink-0 text-violet-600" aria-hidden />
                  )}
                  <span className="truncate text-sm font-medium text-gray-900">{item.title}</span>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                      item.kind === 'task'
                        ? 'bg-slate-100 text-slate-700'
                        : 'bg-violet-100 text-violet-800'
                    )}
                  >
                    {item.kind === 'task' ? t('timeline.badgeTask') : t('timeline.badgeMilestone')}
                  </span>
                  {item.priority === 'high' ? (
                    <span className="shrink-0 text-[10px] font-semibold uppercase text-red-600">
                      {t('timeline.priorityHigh')}
                    </span>
                  ) : null}
                </div>
                <time
                  dateTime={item.dateIso}
                  className={cn(
                    'shrink-0 text-sm tabular-nums',
                    item.overdue ? 'font-semibold text-red-600' : 'text-gray-600'
                  )}
                >
                  {item.overdue ? `${t('timeline.overdue')} · ` : ''}
                  {item.dateLabel}
                </time>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  )
}
