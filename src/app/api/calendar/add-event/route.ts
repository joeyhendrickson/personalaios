import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getValidCalendarAccessToken } from '@/lib/calendar/connection'
import { applyCalendarEvent, CalendarApplyError } from '@/lib/calendar/apply-event'
import { CalendarPlanError, planCalendarEvent } from '@/lib/calendar/event-plan'
import {
  createCalendarEvent,
  GoogleCalendarRequestError,
  listPrimaryCalendarBusy,
  lookupCalendarEvent,
} from '@/lib/google-calendar'

function googleStatus(error: unknown): number {
  return error instanceof GoogleCalendarRequestError ? error.status : 0
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const userId = user.id
    const plan = planCalendarEvent(await request.json().catch(() => null))

    async function getAccessToken(forceRefresh = false) {
      try {
        return (await getValidCalendarAccessToken(supabase, userId, { forceRefresh })).accessToken
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Google Calendar not connected'
        throw new GoogleCalendarRequestError(message, /reconnect/i.test(message) ? 401 : 400)
      }
    }

    const apply = (accessToken: string) =>
      applyCalendarEvent(plan, userId, {
        lookup: (id) => lookupCalendarEvent(accessToken, id),
        busy: (range) => listPrimaryCalendarBusy(accessToken, range),
        insert: (identity) => createCalendarEvent(accessToken, plan, identity),
        isDuplicate: (error) => googleStatus(error) === 409,
      })

    const accessToken = await getAccessToken()
    let result
    try {
      result = await apply(accessToken)
    } catch (error) {
      if (googleStatus(error) !== 401) throw error
      result = await apply(await getAccessToken(true))
    }

    if (!result.reused) {
      try {
        await supabase.from('activity_logs').insert({
          user_id: userId,
          activity_type: 'calendar_event_added',
          description: `Added "${plan.summary}" to Google Calendar`,
          metadata: { recurrence: plan.recurrence, recurrenceCount: plan.recurrenceCount },
        })
      } catch {
        // Event already exists on Google Calendar — do not fail the request.
      }
    }

    return NextResponse.json({
      ok: true,
      event: result.event,
      reused: result.reused,
      recurrenceCount: plan.recurrenceCount,
    })
  } catch (error) {
    if (error instanceof CalendarPlanError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    if (error instanceof CalendarApplyError) {
      return NextResponse.json(
        { error: error.message, conflict: error.conflict },
        { status: error.status }
      )
    }
    const status = googleStatus(error)
    if (error instanceof GoogleCalendarRequestError && status === 400) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    if (status === 401 || status === 403) {
      return NextResponse.json(
        {
          error:
            'Reconnect Google Calendar and allow calendar access so we can check availability before adding events.',
          needsReauth: true,
        },
        { status: 400 }
      )
    }
    console.error('Add calendar event failed:', error)
    return NextResponse.json(
      { error: 'Could not confirm the event with Google Calendar. Retry the same preview.' },
      { status: 502 }
    )
  }
}
