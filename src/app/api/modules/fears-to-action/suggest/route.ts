import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { loadExercise, loadLifeContext, upsertExercise } from '@/lib/fears-to-action/persist'
import { suggestActionPlacements } from '@/lib/fears-to-action/suggest'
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
    if (exercise.actions.length === 0) {
      return NextResponse.json({ error: 'Add at least one action first' }, { status: 400 })
    }

    const context = await loadLifeContext(supabase, user.id)
    const suggestions = await suggestActionPlacements({
      fears: exercise.fears,
      actions: exercise.actions,
      goals: context.goals,
      projects: context.projects,
    })

    const suggestionById = new Map(suggestions.map((item) => [item.action_id, item]))
    const actions = exercise.actions.map((action) => {
      const suggestion = suggestionById.get(action.id)
      if (!suggestion) return action
      return {
        ...action,
        kind: suggestion.kind,
        existing_project_id: suggestion.existing_project_id,
        existing_project_title: suggestion.existing_project_title,
        suggested_project_title: suggestion.suggested_project_title,
        alignment_type: suggestion.alignment_type,
        aligned_goal_id: suggestion.aligned_goal_id,
        aligned_goal_title: suggestion.aligned_goal_title,
        alignment_note: suggestion.alignment_note,
      }
    })

    const saved = await upsertExercise(supabase, user.id, sessionId, 'convert', undefined, actions)

    return NextResponse.json({
      session: saved.session,
      fears: saved.fears,
      actions: saved.actions,
      suggestions,
      goals: context.goals,
      projects: context.projects,
    })
  } catch (error) {
    console.error('Fears to Action suggest:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to suggest placements' },
      { status: 400 }
    )
  }
}
