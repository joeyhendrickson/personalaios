import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createRecommitTask } from '@/lib/demon-slayer/finish'
import { concludeSession, loadSession } from '@/lib/demon-slayer/persist'
import { concludeSchema } from '@/lib/demon-slayer/validate'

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
    const { sessionId, createTask } = concludeSchema.parse(await request.json())
    const existing = await loadSession(supabase, user.id, sessionId)
    if (!existing) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    const started = new Date(existing.started_at).getTime()
    const minutesSpent = Math.max(1, Math.round((Date.now() - started) / 60000))

    let createdTaskId: string | null = existing.phase_data.created_task_id
    if (
      createTask !== false &&
      !createdTaskId &&
      existing.phase_data.recommit_action_title.trim()
    ) {
      createdTaskId = await createRecommitTask(
        supabase,
        user.id,
        existing.phase_data.recommit_action_title
      )
    }

    const vision = existing.phase_data.vision_refreshed.trim() || existing.context_snapshot.vision
    const habit = existing.phase_data.recommit_habit_title.trim()
    const fear = existing.phase_data.protected_fear.trim()
    const conclusionParts = [
      vision ? `Vision: ${vision.slice(0, 200)}` : null,
      fear ? `Fear named: ${fear.slice(0, 160)}` : null,
      habit ? `Habit reclaim: ${habit}` : null,
      createdTaskId ? 'One task added to the board.' : null,
    ].filter(Boolean)

    const session = await concludeSession(
      supabase,
      user.id,
      existing,
      conclusionParts.join(' · ') || 'Returned to the life you are building.',
      minutesSpent,
      createdTaskId
    )

    return NextResponse.json({ session })
  } catch (error) {
    console.error('Demon Slayer conclude:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to conclude' },
      { status: 400 }
    )
  }
}
