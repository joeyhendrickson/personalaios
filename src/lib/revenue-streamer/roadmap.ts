import type { RsRoadmap, RsScenario, RsStream } from './types'

const WEEKS_PER_MONTH = 52 / 12
const weeks = (months: number) => Math.round(months * WEEKS_PER_MONTH)
const duration = (s: RsStream) =>
  s.estimated_months === 0 ? 0 : Math.max(1, weeks(s.estimated_months ?? 3))
const hasEstimate = (s: RsStream) =>
  s.estimated_months !== null && s.estimated_monthly_revenue_usd !== null

export const ROADMAP_SCENARIOS: Record<RsScenario, { name: string; focus: string }> = {
  fastest: {
    name: 'Fastest to revenue',
    focus: 'Prioritizes a shorter setup for a stream with estimated revenue.',
  },
  upside: {
    name: 'Highest upside first',
    focus: 'Prioritizes higher estimated monthly revenue, regardless of likelihood.',
  },
  'best-fit': {
    name: 'Best fit by scores',
    focus:
      'Prioritizes higher likelihood and value, and lower difficulty. Weekly hours are not available.',
  },
}

export function buildRevenueRoadmap(
  streams: RsStream[],
  goalRevenueUsd: number | null,
  goalMonths: number | null,
  scenario: RsScenario,
  parallelSetups: 1 | 2 = 1
): RsRoadmap {
  const horizonWeeks = weeks(goalMonths ?? 12)
  const potential = (s: RsStream) => (hasEstimate(s) ? s.estimated_monthly_revenue_usd! : 0)
  const fit = (s: RsStream) => (s.value_score * s.probability) / s.difficulty
  const byId = new Map(streams.map((s) => [s.id, s]))
  const ordered: RsStream[] = []
  const seen = new Set<string>()
  const setupRemaining = (stream: RsStream) => {
    let remaining = 0
    const chain = new Set(seen)
    let next: RsStream | undefined = stream
    while (next && !chain.has(next.id)) {
      chain.add(next.id)
      remaining += duration(next)
      next = byId.get(next.parent_stream_id ?? '')
    }
    return remaining
  }
  const score = (s: RsStream) => {
    if (scenario === 'best-fit') return fit(s)
    if (scenario === 'upside') return potential(s)
    return potential(s) > 0 ? -setupRemaining(s) : -Infinity
  }
  const place = (stream: RsStream) => {
    if (seen.has(stream.id)) return
    seen.add(stream.id)
    const parent = byId.get(stream.parent_stream_id ?? '')
    if (parent) place(parent)
    ordered.push(stream)
  }
  while (seen.size < byId.size) {
    const [next] = [...byId.values()]
      .filter((s) => !seen.has(s.id))
      .sort((a, b) => score(b) - score(a) || duration(a) - duration(b) || a.id.localeCompare(b.id))
    place(next)
  }

  const lanes = Array.from({ length: parallelSetups }, () => [] as { start: number; end: number }[])
  const endById = new Map<string, number>()
  const segments = ordered.map((s) => {
    const parentEnd = endById.get(s.parent_stream_id ?? '') ?? 0
    const setup = duration(s)
    const starts = lanes.map((reservations) => {
      let candidate = parentEnd
      for (const reserved of reservations) {
        if (parallelSetups === 2 && candidate + setup <= reserved.start) break
        candidate = Math.max(candidate, reserved.end)
      }
      return candidate
    })
    const start = Math.min(...starts)
    const lane = starts.indexOf(start)
    if (setup > 0) {
      lanes[lane].push({ start, end: start + setup })
      lanes[lane].sort((a, b) => a.start - b.start)
    }
    endById.set(s.id, start + setup)
    return {
      stream_id: s.id,
      start_week: start,
      duration_weeks: setup,
      parallel_group: lane,
    }
  })
  const lastSetupEnd = Math.max(0, ...endById.values())

  const earning = segments.flatMap((seg) => {
    const monthly = potential(byId.get(seg.stream_id)!)
    return monthly > 0 ? [{ monthly, setupEnds: seg.start_week + seg.duration_weeks }] : []
  })
  const cumulative = Array.from(
    { length: horizonWeeks },
    (_, i) =>
      Math.round(
        100 *
          earning.reduce(
            (total, { monthly, setupEnds }) =>
              total + (Math.max(0, i + 1 - setupEnds) * monthly) / WEEKS_PER_MONTH,
            0
          )
      ) / 100
  )
  const targetIndex =
    goalRevenueUsd === null ? -1 : cumulative.findIndex((value) => value >= goalRevenueUsd)
  const missing = ordered.filter((s) => !hasEstimate(s)).length
  const unscheduledParents = ordered.some(
    (s) => s.parent_stream_id && !byId.has(s.parent_stream_id)
  )

  return {
    scenario,
    parallel_setups: parallelSetups,
    segments,
    projected_cumulative_revenue_usd: cumulative,
    first_revenue_week: earning.length ? Math.min(...earning.map((s) => s.setupEnds)) + 1 : null,
    target_week: targetIndex < 0 ? null : targetIndex + 1,
    missing_estimates: missing,
    notes: `${ROADMAP_SCENARIOS[scenario].focus} ${parallelSetups === 1 ? 'One setup at a time' : 'Up to two setups can overlap'}; selected parents come first. Gross revenue starts after setup at a flat monthly rate, before costs or taxes. No probability discount or ongoing capacity modeled.${missing ? ` ${missing} stream(s) missing an estimate are excluded from revenue; unknown setup uses 3 months.` : ''}${unscheduledParents ? ' Unselected parents are assumed ready; verify them before launching branches.' : ''}${goalMonths === null ? ' Uses a 12-month horizon.' : ''}`,
    meets_revenue_goal: goalRevenueUsd === null || targetIndex >= 0,
    meets_time_goal:
      lastSetupEnd <= horizonWeeks && ordered.every((s) => s.estimated_months !== null),
  }
}
