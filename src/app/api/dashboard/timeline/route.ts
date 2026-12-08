import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildUpcomingTimeline, countOpenTasksMissingDueDate } from '@/lib/dashboard/timeline'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const [tasksResult, projectsResult] = await Promise.all([
      supabase
        .from('tasks')
        .select('id, title, status, priority, due_date, completed_at')
        .eq('user_id', user.id)
        .order('due_date', { ascending: true, nullsFirst: false })
        .limit(200),
      supabase
        .from('projects')
        .select('id, title, is_completed, priority, deadline, target_date')
        .eq('user_id', user.id)
        .limit(80),
    ])

    const tasks = (tasksResult.data ?? []) as Array<Record<string, unknown>>
    const projects = (projectsResult.data ?? []) as Array<Record<string, unknown>>

    const items = buildUpcomingTimeline(tasks, projects)
    const missingDueDates = countOpenTasksMissingDueDate(tasks)

    return NextResponse.json({
      items,
      missingDueDates: missingDueDates.total,
      highPriorityWithoutDueDate: missingDueDates.highPriorityTitles,
    })
  } catch (error) {
    console.error('dashboard timeline error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
