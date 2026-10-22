import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { commitSelectedActions } from '@/lib/fears-to-action/commit'
import { loadExercise } from '@/lib/fears-to-action/persist'
import { commitSchema } from '@/lib/fears-to-action/validate'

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
    const { sessionId, actionIds } = commitSchema.parse(await request.json())
    const exercise = await loadExercise(supabase, user.id, sessionId)
    if (!exercise) {
      return NextResponse.json({ error: 'Exercise not found' }, { status: 404 })
    }

    const selected = exercise.actions.filter(
      (action) => actionIds.includes(action.id) && action.kind !== 'skip'
    )
    if (selected.length === 0) {
      return NextResponse.json({ error: 'Select at least one action to add' }, { status: 400 })
    }

    const committed = await commitSelectedActions(supabase, user.id, selected)
    const byId = new Map(committed.map((action) => [action.id, action]))
    const actions = exercise.actions.map((action) => byId.get(action.id) ?? action)

    return NextResponse.json({
      session: exercise.session,
      fears: exercise.fears,
      actions,
    })
  } catch (error) {
    console.error('Fears to Action commit:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to add LifeStacks items' },
      { status: 400 }
    )
  }
}
