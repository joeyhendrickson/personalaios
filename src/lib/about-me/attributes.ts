export type AboutMeAttribute = {
  name: string
  category: string
  evidence: string
  confidence: number
  /** How this attribute should color personality assumptions */
  assumption?: string
}

export const ATTRIBUTE_CATEGORIES = [
  'drive',
  'relating',
  'thinking',
  'values',
  'energy',
  'communication',
  'identity',
  'astrology',
] as const

export type AboutMeAttributeCategory = (typeof ATTRIBUTE_CATEGORIES)[number]

const STOPWORDS = new Set([
  'this',
  'that',
  'with',
  'from',
  'your',
  'youre',
  'have',
  'been',
  'were',
  'they',
  'them',
  'their',
  'about',
  'into',
  'just',
  'like',
  'when',
  'what',
  'which',
  'would',
  'could',
  'should',
  'there',
  'here',
  'also',
  'more',
  'than',
  'then',
  'some',
  'very',
  'really',
  'and',
  'the',
  'for',
])

export function normalizeAttributeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function sanitizeAttributes(raw: unknown): AboutMeAttribute[] {
  if (!Array.isArray(raw)) return []
  const out: AboutMeAttribute[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const name = typeof row.name === 'string' ? normalizeAttributeName(row.name) : ''
    if (name.length < 3 || seen.has(name)) continue
    seen.add(name)
    const category =
      typeof row.category === 'string' &&
      ATTRIBUTE_CATEGORIES.includes(row.category as AboutMeAttributeCategory)
        ? row.category
        : 'identity'
    const evidence = typeof row.evidence === 'string' ? row.evidence.trim().slice(0, 240) : ''
    const confidence =
      typeof row.confidence === 'number' && Number.isFinite(row.confidence)
        ? Math.min(1, Math.max(0, row.confidence))
        : 0.55
    const assumption = typeof row.assumption === 'string' ? row.assumption.trim().slice(0, 220) : ''
    out.push({
      name,
      category,
      evidence,
      confidence,
      ...(assumption ? { assumption } : {}),
    })
    if (out.length >= 10) break
  }
  return out
}

export function distinctiveThemeWords(summary: string): string[] {
  return summary
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 5 && !STOPWORDS.has(w))
    .slice(0, 40)
}

export function estimatePersonalityConfidence(input: {
  totalWords: number
  documentCount: number
  sourceTypes: number
  attributeCount: number
  zodiacResolved: boolean
  hasNarrativeSummary?: boolean
}): number {
  const wordScore = 1 - Math.exp(-(input.totalWords || 0) / 2000)
  const docScore = Math.min((input.documentCount || 0) / 4, 1)
  const diversity = Math.min((input.sourceTypes || 0) / 3, 1)
  const attr = Math.min((input.attributeCount || 0) / 6, 1)
  const summaryBonus = input.hasNarrativeSummary ? 0.1 : 0
  const zodiacBonus = input.zodiacResolved ? 0.04 : 0
  const raw =
    0.32 * wordScore + 0.22 * docScore + 0.16 * diversity + 0.2 * attr + summaryBonus + zodiacBonus
  return Math.round(Math.min(0.97, Math.max(0.12, raw)) * 100) / 100
}
