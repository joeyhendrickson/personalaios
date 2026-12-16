import { z } from 'zod'

export const sobrietyDateSchema = z.iso.date().refine((date) => !date.startsWith('0000-'))

export function reviewVisitDates(place: {
  sample_dates?: string[]
  last_seen_date?: string | null
}): string[] {
  const dates = place.sample_dates?.length
    ? place.sample_dates
    : place.last_seen_date
      ? [place.last_seen_date]
      : []
  return [...new Set(dates)].filter((date) => sobrietyDateSchema.safeParse(date).success)
}

const reviewPlaceSchema = z
  .object({
    merchant_name: z.string().min(1).max(200),
    category: z.enum(['bar', 'restaurant', 'other']),
    visit_count: z.number().int().min(1).optional(),
    total_spend: z.number().min(0).optional(),
    last_seen_date: sobrietyDateSchema.nullable().optional(),
    sample_dates: z.array(sobrietyDateSchema).max(30).optional(),
    transaction_ids: z.array(z.string()).optional(),
    confirmed_drinks: z
      .array(z.object({ date: sobrietyDateSchema, count: z.number().int().min(1).max(50) }))
      .max(30)
      .default([]),
  })
  .superRefine((place, ctx) => {
    const visitDates = new Set(reviewVisitDates(place))
    for (const [index, confirmation] of place.confirmed_drinks.entries()) {
      if (!visitDates.delete(confirmation.date)) {
        ctx.addIssue({
          code: 'custom',
          path: ['confirmed_drinks', index, 'date'],
          message: 'Confirm each listed visit date at most once.',
        })
      }
    }
  })

export const placeReviewSchema = z
  .object({ places: z.array(reviewPlaceSchema).min(1).max(40) })
  .superRefine(({ places }, ctx) => {
    const confirmedDates = new Set<string>()
    for (const [index, place] of places.entries()) {
      for (const confirmation of place.confirmed_drinks) {
        if (confirmedDates.has(confirmation.date)) {
          ctx.addIssue({
            code: 'custom',
            path: ['places', index, 'confirmed_drinks'],
            message: 'Log the total drink count for a date under just one place.',
          })
        }
        confirmedDates.add(confirmation.date)
      }
    }
  })
