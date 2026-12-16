import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'
import { syncSobrietyBadges } from '@/lib/sobriety/award'
import { placeReviewSchema, reviewVisitDates } from '@/lib/sobriety/place-review'

const patchSchema = z.object({
  id: z.string().uuid(),
  highlighted: z.boolean().optional(),
  user_confirmed: z.boolean().optional(),
})

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = placeReviewSchema.parse(await request.json())
    const savedPlaces = []
    const addedLogDates: string[] = []
    const unchangedLogDates: string[] = []

    for (const place of body.places) {
      const { data: row, error } = await supabase
        .from('sobriety_influence_places')
        .upsert(
          {
            user_id: user.id,
            merchant_name: place.merchant_name,
            category: place.category,
            visit_count: place.visit_count ?? 1,
            last_seen_date: place.last_seen_date ?? null,
            total_spend: place.total_spend ?? 0,
            highlighted: true,
            user_confirmed: true,
          },
          { onConflict: 'user_id,merchant_name' }
        )
        .select()
        .single()

      if (error || !row) {
        throw new Error(error?.message ?? 'Could not save place')
      }
      savedPlaces.push(row)

      const confirmed = new Map(place.confirmed_drinks.map(({ date, count }) => [date, count]))
      for (const visitDate of reviewVisitDates(place)) {
        const count = confirmed.get(visitDate)
        let added = false
        if (count !== undefined) {
          // Insert only. An existing check-in wins even if it arrived during review.
          const { data: entry, error: logError } = await supabase
            .from('sobriety_daily_logs')
            .upsert(
              {
                user_id: user.id,
                log_date: visitDate,
                drank: true,
                drink_count: count,
                source: 'budget_place',
              },
              { onConflict: 'user_id,log_date', ignoreDuplicates: true }
            )
            .select('id')
            .maybeSingle()
          if (logError) throw new Error(logError.message)
          added = Boolean(entry)
          ;(added ? addedLogDates : unchangedLogDates).push(visitDate)
        }

        const { error: visitError } = await supabase.from('sobriety_place_visits').insert({
          user_id: user.id,
          place_id: row.id,
          transaction_id: place.transaction_ids?.[0] ?? null,
          visit_date: visitDate,
          amount: place.total_spend ?? null,
          merchant_name: place.merchant_name,
          added_to_log: added,
        })
        if (visitError) throw new Error(visitError.message)
      }
    }

    const newBadges = await syncSobrietyBadges(supabase, user.id)
    return NextResponse.json({
      places: savedPlaces,
      addedLogDates,
      unchangedLogDates,
      newBadges,
      success: true,
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: error.issues }, { status: 400 })
    }
    return NextResponse.json(
      {
        error: 'Failed to save places',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = patchSchema.parse(await request.json())
    const updates: Record<string, unknown> = {}
    if (typeof body.highlighted === 'boolean') updates.highlighted = body.highlighted
    if (typeof body.user_confirmed === 'boolean') updates.user_confirmed = body.user_confirmed

    const { data, error } = await supabase
      .from('sobriety_influence_places')
      .update(updates)
      .eq('id', body.id)
      .eq('user_id', user.id)
      .select()
      .single()

    if (error) {
      return NextResponse.json(
        { error: 'Failed to update place', details: error.message },
        { status: 500 }
      )
    }
    return NextResponse.json({ place: data, success: true })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: error.issues }, { status: 400 })
    }
    return NextResponse.json(
      {
        error: 'Failed to update place',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
