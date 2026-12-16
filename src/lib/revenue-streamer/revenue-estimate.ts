/** Parse stated monthly revenue from user/LLM text (price × capacity when both appear). */

export function parseUsdAmount(raw: string): number | null {
  const cleaned = raw.replace(/\$/g, '').replace(/,/g, '').trim()
  if (!cleaned) return null
  const n = Number(cleaned)
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** Dollar amounts that describe client/student outcomes, not what the user charges. */
function maskClientOutcomeRevenue(text: string): string {
  let t = text
  const patterns = [
    /\$\s*[\d,]+(?:\s*[-–—]\s*\$\s*[\d,]+)?\s+per\s+month\s+in\s+revenue[^,.;]*/gi,
    /(?:building|achieve|achieving|generate|generating|target(?:ing)?)\s+\$\s*[\d,]+(?:\s*[-–—]\s*\$\s*[\d,]+)?\s+per\s+month\s+[^,.;]*/gi,
    /(?:earn|earning|make|making)\s+\$\s*[\d,]+(?:\s*[-–—]\s*\$\s*[\d,]+)?\s+per\s+month\s+on\s+[^,.;]*/gi,
  ]
  for (const re of patterns) {
    t = t.replace(re, ' ')
  }
  return t
}

function splitRevenueClauses(text: string): string[] {
  const masked = maskClientOutcomeRevenue(text)
  const chunks = masked
    .split(/\s*,\s+(?=with\s+a\s+\$|\$|charge\s+)/i)
    .flatMap((part) => part.split(/\s+(?:and\s+)?charge\s+(?:about\s+|around\s+|roughly\s+)?/i))
    .flatMap((part) => part.split(/\s+with\s+a\s+(?=\$)/i))
    .map((s) => s.trim())
    .filter((s) => s.length > 6)

  if (chunks.length === 0 && masked.trim()) return [masked.trim()]
  return chunks
}

function maxUnitsInClause(clause: string): number | null {
  const patterns = [
    /(?:up\s+to\s+(?:about\s+)?|max(?:imum)?\s+(?:of\s+)?|cap(?:acity)?\s+(?:of\s+)?|about\s+)(\d{1,6})\s*(?:users?|customers?|clients?|subscribers?|seats?|members?|students?|people|attendees?)/i,
    /(\d{1,6})\s*(?:users?|customers?|clients?|subscribers?|seats?|members?|students?|people|attendees?)\s+max/i,
  ]
  let best: number | null = null
  for (const re of patterns) {
    const m = clause.match(re)
    if (!m) continue
    const n = Number(m[1])
    if (Number.isFinite(n) && n > 0) best = best == null ? n : Math.max(best, n)
  }
  return best
}

function perUserMonthlyInClause(clause: string): number | null {
  const patterns = [
    /\$\s*([\d,]+(?:\.\d{1,2})?)\s*(?:\/\s*mo(?:nth)?s?)\s*(?:program\s+)?(?:for\s+[^.$]{0,120}\s+)?per\s+(?:user|customer|client|subscriber|seat|member|student)/i,
    /\$\s*([\d,]+(?:\.\d{1,2})?)\s+per\s+month\s+(?:program\s+)?(?:for\s+[^.$]{0,120}\s+)?per\s+(?:user|customer|client|subscriber|seat|member|student)/i,
    /\$\s*([\d,]+(?:\.\d{1,2})?)\s+per\s+(?:user|customer|client|subscriber|seat|member|student)\s+per\s+month/i,
  ]
  for (const re of patterns) {
    const m = clause.match(re)
    if (!m) continue
    const amount = parseUsdAmount(m[1])
    if (amount != null && amount > 0) return amount
  }
  return null
}

function flatMonthlyInClause(clause: string): number | null {
  if (
    /\bper\s+(?:user|customer|client|subscriber|workshop|session|ticket|person|attendee)\b/i.test(
      clause
    )
  ) {
    return null
  }
  const patterns = [
    /\$\s*([\d,]+(?:\.\d{1,2})?)\s*(?:\/\s*mo(?:nth)?s?)(?!\s*per)/i,
    /\$\s*([\d,]+(?:\.\d{1,2})?)\s+per\s+month(?!\s+per)/i,
  ]
  for (const re of patterns) {
    const m = clause.match(re)
    if (!m) continue
    const amount = parseUsdAmount(m[1])
    if (amount != null && amount > 0) return amount
  }
  return null
}

/** Per-ticket / per-workshop / per-session revenue for one event (→ monthly at 1 event/mo). */
function eventRevenueInClause(clause: string): number | null {
  const priceMatch = clause.match(
    /\$\s*([\d,]+(?:\.\d{1,2})?)\s*(?:per\s+(?:workshop|session|ticket|seat|person|attendee|class)|each)/i
  )
  if (!priceMatch) return null
  const price = parseUsdAmount(priceMatch[1])
  if (price == null || price <= 0) return null
  const units = maxUnitsInClause(clause)
  if (units != null && units > 0) return Math.round(price * units)
  return Math.round(price)
}

function inferClauseMonthlyUsd(clause: string): number | null {
  const perUser = perUserMonthlyInClause(clause)
  const units = maxUnitsInClause(clause)
  if (perUser != null && units != null && units > 0) {
    return Math.round(perUser * units)
  }
  if (perUser != null) return Math.round(perUser)

  const event = eventRevenueInClause(clause)
  if (event != null) return event

  const flat = flatMonthlyInClause(clause)
  if (flat != null) {
    if (
      units != null &&
      units > 1 &&
      /\bper\s+(?:user|customer|client|subscriber|seat|member)\b/i.test(clause)
    ) {
      return Math.round(flat * units)
    }
    return Math.round(flat)
  }

  return null
}

/**
 * Best-effort max monthly USD from natural-language pricing in the write-up.
 * Returns null when pricing is too ambiguous to infer safely.
 */
export function inferMaxMonthlyRevenueUsd(...textParts: string[]): number | null {
  const text = textParts.filter(Boolean).join('\n')
  if (!text.trim()) return null

  const clauses = splitRevenueClauses(text)
  let total = 0
  let parts = 0

  for (const clause of clauses) {
    const part = inferClauseMonthlyUsd(clause)
    if (part != null && part > 0) {
      total += part
      parts += 1
    }
  }

  if (parts === 0) return null
  return Math.round(total)
}

/** Prefer explicit clause-scoped math; reject LLM totals that mix unrelated dollar amounts. */
export function reconcileMonthlyRevenueUsd(llmMonthly: number, ...textParts: string[]): number {
  const inferred = inferMaxMonthlyRevenueUsd(...textParts)
  const llm = Math.max(0, llmMonthly)

  if (inferred == null || inferred <= 0) return llm
  if (llm <= 0) return inferred

  if (llm > inferred * 2.5 || (llm >= 50_000 && llm > inferred * 1.5)) return inferred
  if (llm < inferred * 0.85) return inferred
  return llm
}
