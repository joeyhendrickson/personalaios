import { localDateString, localHourMinute } from '@/lib/fitness/snapshot-daily-energy'

export function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function zonedLocalToUtc(
  localDate: string,
  hour: number,
  minute: number,
  timeZone: string
): Date {
  let guess = new Date(`${localDate}T${pad2(hour)}:${pad2(minute)}:00.000Z`)
  for (let i = 0; i < 8; i++) {
    const shownDate = localDateString(timeZone, guess)
    const shown = localHourMinute(timeZone, guess)
    const targetMin = hour * 60 + minute
    const shownMin = shown.hour * 60 + shown.minute
    let deltaMin = targetMin - shownMin
    if (shownDate < localDate) deltaMin += 24 * 60
    if (shownDate > localDate) deltaMin -= 24 * 60
    if (deltaMin === 0) return guess
    guess = new Date(guess.getTime() + deltaMin * 60_000)
  }
  return guess
}

export function addLocalDays(localDate: string, days: number): string {
  const [y, m, d] = localDate.split('-').map(Number)
  const utc = new Date(Date.UTC(y, m - 1, d + days))
  return utc.toISOString().slice(0, 10)
}

export function weekdayIndexForTimezone(timezone: string, at = new Date()): number {
  const label = new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'short' }).format(
    at
  )
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
  return map[label] ?? at.getUTCDay()
}

export function weekdayNameForTimezone(timezone: string, at = new Date()): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'long' }).format(at)
}

export function sundayOfLocalWeek(localDate: string, weekdayIndex: number): string {
  return addLocalDays(localDate, -weekdayIndex)
}
