import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { runAboutMeAdvisorTurn } from '@/lib/about-me/advisor-turn'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser()
    if (error || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = (await request.json()) as {
      userMessage?: string
      assistantMessage?: string
    }
    const userMessage = (body.userMessage || '').trim()
    const assistantMessage = (body.assistantMessage || '').trim()
    if (!userMessage || !assistantMessage) {
      return NextResponse.json({ error: 'Missing conversation text' }, { status: 400 })
    }

    await runAboutMeAdvisorTurn({
      userId: user.id,
      userMessage,
      assistantMessage,
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[about-me/advisor-turn POST]', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
