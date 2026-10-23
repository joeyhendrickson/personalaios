import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { composeExerciseConclusion } from '@/lib/fears-to-action/conclude'
import { loadExercise, loadExerciseBundle, loadLifeContext } from '@/lib/fears-to-action/persist'
import { minutesBetween } from '@/lib/fears-to-action/prioritize'
import type { FtaValueSummary } from '@/lib/fears-to-action/types'
import { sessionIdSchema } from '@/lib/fears-to-action/validate'

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { sessionId } = sessionIdSchema.parse(await request.json())
    const exercise = await loadExercise(supabase, user.id, sessionId)
    if (!exercise) {
      return NextResponse.json({ error: 'Exercise not found' }, { status: 404 })
    }

    const context = await loadLifeContext(supabase, user.id)
    const minutes = minutesBetween(exercise.session.started_at)
    const summary: FtaValueSummary = {
      minutes_spent: minutes,
      fears_count: exercise.fears.length,
      actions_count: exercise.actions.length,
      tasks_added: exercise.actions.filter(
        (action) => action.created_task_id && action.kind === 'task'
      ).length,
      projects_created: exercise.actions.filter((action) => action.created_project_id).length,
      fires_added: exercise.actions.filter(
        (action) => action.created_task_id && action.kind === 'fire'
      ).length,
      aligned_count: exercise.actions.filter((action) => action.alignment_type === 'aligns').length,
      gap_count: exercise.actions.filter((action) => action.alignment_type === 'gap').length,
    }

    const conclusion = await composeExerciseConclusion({
      minutes,
      fears: exercise.fears,
      actions: exercise.actions,
      summary,
      vision: context.vision,
      projectTitles: context.projects.map((project) => project.title),
    })

    const { data, error } = await supabase
      .from('fears_to_action_sessions')
      .update({
        status: 'complete',
        completed_at: new Date().toISOString(),
        minutes_spent: minutes,
        conclusion,
        value_summary: summary,
      })
      .eq('id', sessionId)
      .eq('user_id', user.id)
      .select('*')
      .single()

    if (error || !data) {
      throw new Error(error?.message || 'Failed to save conclusion')
    }

    const bundle = await loadExerciseBundle(supabase, user.id)
    return NextResponse.json({
      session: {
        ...exercise.session,
        status: 'complete',
        completed_at: data.completed_at,
        minutes_spent: minutes,
        conclusion,
        value_summary: summary,
      },
      fears: exercise.fears,
      actions: exercise.actions,
      ...bundle,
    })
  } catch (error) {
    console.error('Fears to Action conclude:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to write conclusion' },
      { status: 400 }
    )
  }
}
