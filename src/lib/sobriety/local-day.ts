/** Use the check-in device's time zone, with UTC for callers that don't supply one. */
export function sobrietyLocalDay(timeZone?: string | null, at = new Date()): string {
  if (timeZone && timeZone.length <= 100) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(at)
      const part = (type: 'year' | 'month' | 'day') => parts.find((p) => p.type === type)?.value
      return `${part('year')}-${part('month')}-${part('day')}`
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
    }
  }
  return at.toISOString().slice(0, 10)
}
