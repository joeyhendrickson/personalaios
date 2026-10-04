export type TaxAdvisorQuarter = 1 | 2 | 3 | 4

export function calendarQuarter(at = new Date()): TaxAdvisorQuarter {
  const month = at.getMonth() + 1
  if (month <= 3) return 1
  if (month <= 6) return 2
  if (month <= 9) return 3
  return 4
}

export function taxYearBounds(year: number): { start: string; end: string } {
  return { start: `${year}-01-01`, end: `${year}-12-31` }
}

export function daysInclusive(start: string, end: string): number {
  const a = Date.parse(`${start}T00:00:00`)
  const b = Date.parse(`${end}T00:00:00`)
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 1
  return Math.max(1, Math.round((b - a) / 86_400_000) + 1)
}

export function yearProgress(
  year: number,
  at = new Date()
): {
  today: string
  daysElapsed: number
  daysInYear: number
  remainingDays: number
  fractionElapsed: number
} {
  const { start, end } = taxYearBounds(year)
  const today = at.toISOString().split('T')[0]
  const clampedToday = today < start ? start : today > end ? end : today
  const daysInYear = daysInclusive(start, end)
  const daysElapsed = daysInclusive(start, clampedToday)
  return {
    today: clampedToday,
    daysElapsed,
    daysInYear,
    remainingDays: Math.max(0, daysInYear - daysElapsed),
    fractionElapsed: daysElapsed / daysInYear,
  }
}

export function quarterPlaybook(
  quarter: TaxAdvisorQuarter,
  nextYear: number
): {
  title: string
  stance: string
  priorities: string[]
} {
  if (quarter === 1) {
    return {
      title: 'Q1 — Protect profit and cut waste',
      stance:
        'Conservative. Keep the books clean, raise cash conversion, and cut anything that does not fund this year’s revenue.',
      priorities: [
        'Hold discretionary spend until a category has already paid for itself.',
        'Tighten collections and invoice cadence before buying new tools.',
        'Only buy what keeps current operations running — not expansion bets.',
        `Build a cash reserve so later quarters can fund ${nextYear} pipeline without panic.`,
      ],
    }
  }
  if (quarter === 2) {
    return {
      title: 'Q2 — Press the revenue that is already working',
      stance:
        'Double down. Put time and modest spend behind offers, properties, or clients that already convert.',
      priorities: [
        'Reinvest in the Schedule C or rental line that is proving demand.',
        'Raise prices or package retainers on repeat work instead of adding unproven services.',
        'Cut experiments that have not produced revenue after a full quarter.',
        'Keep write-offs tied to a named income stream, not a vague “growth” story.',
      ],
    }
  }
  if (quarter === 3) {
    return {
      title: `Q3 — Add scale and seed ${nextYear} Q1`,
      stance: 'Scale what works and start the next-year pipeline now. Buy capacity, not novelty.',
      priorities: [
        'Add operational capacity (help, systems, equipment) only where Q2 revenue already exists.',
        `Start ${nextYear} Q1 offers, listings, or retainers while this year’s books still have room.`,
        'Separate personal lifestyle spend from deductible operating spend.',
        'Forecast remaining ordinary-and-necessary purchases before Q4 crowding.',
      ],
    }
  }
  return {
    title: `Q4 — High-growth year-end positioning for ${nextYear}`,
    stance:
      'Last-quarter advisory: buy what you actually need to grow operations, consulting, or assets you operate — and time those ordinary-and-necessary expenses so they reduce this year’s taxable profit while seeding next year’s revenue.',
    priorities: [
      'List remaining purchases that are real operating needs (equipment, software, repairs, marketing that already converts, professional help).',
      'Prefer assets and retainers that will still produce income in January, not one-off lifestyle spend labeled as “business.”',
      'Use remaining profit to fund deductible capacity, then keep a cash buffer for estimated taxes.',
      `Package Q4 work into ${nextYear} Q1 retainers, listings, or productized offers so write-offs roll into new revenue.`,
    ],
  }
}
