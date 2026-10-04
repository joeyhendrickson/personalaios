import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getGoogleCalendarOAuthDebug, isGoogleCalendarConfigured } from '@/lib/google-calendar'
import { getCalendarConnection } from '@/lib/calendar/connection'
import { googleCalendarScopeAllowsRead } from '@/lib/calendar/google-scopes'
import { getRequestOrigin } from '@/lib/request-origin'

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const origin = getRequestOrigin(request)
    const configured = isGoogleCalendarConfigured()
    const connection = await getCalendarConnection(supabase, user.id)

    const connected = Boolean(connection && connection.status === 'connected')
    const storedScope = connection?.scope ?? null
    const canReadEvents = !storedScope || googleCalendarScopeAllowsRead(storedScope)

    return NextResponse.json({
      configured,
      connected,
      status: connection?.status ?? null,
      connected_email: connection?.connected_email ?? null,
      can_read_events: connected && canReadEvents,
      oauth: configured ? getGoogleCalendarOAuthDebug(origin) : null,
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load calendar status' },
      { status: 500 }
    )
  }
}
