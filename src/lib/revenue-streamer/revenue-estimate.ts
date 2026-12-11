/** Parse stated monthly revenue from user/LLM text (price × capacity when both appear). */

export function parseUsdAmount(raw: string): number | null {
  const cleaned = raw.replace(/\$/g, '').replace(/,/g, '').trim()
  if (!cleaned) return null
  const n = Number(cleaned)
  return Number.isFinite(n) && n >= 0 ? n : null
}

function extractMaxUnits(text: string): number | null {
  const lower = text.toLowerCase()
  const patterns = [
    /(?:up\s+to\s+(?:about\s+)?|max(?:imum)?\s+(?:of\s+)?|cap(?:acity)?\s+(?:of\s+)?|about\s+)(\d{1,6})\s*(?:users?|customers?|clients?|subscribers?|seats?|members?|students?|people)/i,
    /(\d{1,6})\s*(?:users?|customers?|clients?|subscribers?|seats?|members?|students?)\s+max/i,
    /(\d{1,6})\s+max\s+(?:users?|customers?|clients?|subscribers?|seats?|members?)/i,
  ]
  let best: number | null = null
  for (const re of patterns) {
    const m = lower.match(re)
    if (!m) continue
    const n = Number(m[1])
    if (Number.isFinite(n) && n > 0) {
      best = best == null ? n : Math.max(best, n)
    }
  }
  return best
}

function extractPerUnitMonthlyUsd(text: string): number | null {
  const patterns = [
    /\$\s*([\d,]+(?:\.\d{1,2})?)\s*(?:\/\s*mo(?:nth)?s?)\s*per\s+(?:user|customer|client|subscriber|seat|member|student)/gi,
    /\$\s*([\d,]+(?:\.\d{1,2})?)\s+per\s+month\s+per\s+(?:user|customer|client|subscriber|seat|member|student)/gi,
    /\$\s*([\d,]+(?:\.\d{1,2})?)\s+per\s+(?:user|customer|client|subscriber|seat|member|student)\s+per\s+month/gi,
    /\$\s*([\d,]+(?:\.\d{1,2})?)\s*(?:\/\s*mo(?:nth)?s?)\s*(?:each|ea\.?)/gi,
  ]
  let best: number | null = null
  for (const re of patterns) {
    re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(text)) !== null) {
      const amount = parseUsdAmount(m[1])
      if (amount != null && amount > 0) {
        best = best == null ? amount : Math.max(best, amount)
      }
    }
  }
  return best
}

function extractFlatMonthlyUsd(text: string): number | null {
  const patterns = [
    /\$\s*([\d,]+(?:\.\d{1,2})?)\s*(?:\/\s*mo(?:nth)?s?)(?!\s*per)/gi,
    /\$\s*([\d,]+(?:\.\d{1,2})?)\s+per\s+month(?!\s+per)/gi,
  ]
  let best: number | null = null
  for (const re of patterns) {
    re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(text)) !== null) {
      const amount = parseUsdAmount(m[1])
      if (amount != null && amount > 0) {
        best = best == null ? amount : Math.max(best, amount)
      }
    }
  }
  return best
}

/**
 * Best-effort max monthly USD from natural-language pricing in the write-up.
 * Returns null when pricing is too ambiguous to infer safely.
 */
export function inferMaxMonthlyRevenueUsd(...textParts: string[]): number | null {
  const text = textParts.filter(Boolean).join('\n')
  if (!text.trim()) return null

  const perUnit = extractPerUnitMonthlyUsd(text)
  const maxUnits = extractMaxUnits(text)

  if (perUnit != null && maxUnits != null && maxUnits > 0) {
    return Math.round(perUnit * maxUnits)
  }

  const flat = extractFlatMonthlyUsd(text)
  if (flat != null && maxUnits != null && maxUnits > 1) {
    const hasPerUnitCue = /\bper\s+(?:user|customer|client|subscriber|seat|member)\b/i.test(text)
    if (hasPerUnitCue) return Math.round(flat * maxUnits)
  }

  if (flat != null && maxUnits == null) return Math.round(flat)
  if (perUnit != null && maxUnits == null) return Math.round(perUnit)

  return null
}

/** Prefer explicit price×capacity from text; never let a low LLM guess undercut clear arithmetic. */
export function reconcileMonthlyRevenueUsd(llmMonthly: number, ...textParts: string[]): number {
  const inferred = inferMaxMonthlyRevenueUsd(...textParts)
  if (inferred == null || inferred <= 0) {
    return Math.max(0, llmMonthly)
  }

  const llm = Math.max(0, llmMonthly)
  if (llm <= 0) return inferred

  const perUnit = extractPerUnitMonthlyUsd(textParts.join('\n'))
  const maxUnits = extractMaxUnits(textParts.join('\n'))
  if (perUnit != null && maxUnits != null && maxUnits > 1) {
    return Math.max(inferred, llm)
  }

  if (llm < inferred * 0.9) return inferred
  return Math.max(inferred, llm)
}
