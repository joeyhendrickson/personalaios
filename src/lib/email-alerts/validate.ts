const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function normalizeEmail(value: string | null | undefined): string {
  return (value || '').trim().toLowerCase()
}

export function isValidEmail(value: string | null | undefined): boolean {
  const email = normalizeEmail(value)
  return email.length >= 5 && email.length <= 160 && EMAIL_RE.test(email)
}

export function clampHour(value: unknown, fallback: number): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(23, Math.max(0, Math.round(n)))
}

export function normalizePartnerEmails(
  raw: unknown,
  max = 10
): { emails: string[]; error?: string } {
  if (raw == null) return { emails: [] }
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/[\n,;]+/) : []
  const emails: string[] = []
  for (const item of list) {
    const email = normalizeEmail(
      typeof item === 'string' ? item : String((item as { email?: string })?.email || '')
    )
    if (!email) continue
    if (!isValidEmail(email)) {
      return { emails: [], error: `“${email}” is not a valid email.` }
    }
    if (!emails.includes(email)) emails.push(email)
    if (emails.length > max) {
      return { emails: [], error: `You can add up to ${max} accountability emails.` }
    }
  }
  return { emails }
}
