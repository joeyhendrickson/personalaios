import type {
  ResumeBuilderSource,
  ResumeDocument,
  ResumeExperience,
  ResumeSourceExcerpt,
} from './types'

export type EvidenceProposal = {
  role_index: number
  bullet_index: number
  source_number: number
  quote: string
}

export type EvidenceAnchor = {
  role_index: number
  title: string
  company: string
  bullet: string
  source_id: string
  start: number
  end: number
}

type Source = Pick<ResumeBuilderSource, 'id' | 'title' | 'file_name' | 'content_text'>

// Keep the total model input bounded while giving every selected source a share.
export function evidenceSourceExcerpt(content: string, sourceCount: number): string {
  return content.slice(0, Math.min(10_000, Math.floor(30_000 / Math.max(1, sourceCount))))
}

function findSourceSpan(
  text: string,
  quote: string,
  accept: (start: number, end: number) => boolean
) {
  const phrase = quote.trim()
  if (phrase.length < 12 || phrase.length > 500) return null
  const escaped = phrase
    .split(/\s+/u)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+')
  // Don't accept the quote as a fragment of a word or number at either end.
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'gu')
  for (const match of text.matchAll(pattern)) {
    const start = match.index
    const end = start + match[0].length
    if (end - start <= 800 && accept(start, end)) return { start, end }
  }
  return null
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/gu, ' ').trim()
}

function inRoleContext(text: string, role: ResumeExperience, start: number, end: number): boolean {
  const context = normalize(text.slice(Math.max(0, start - 900), end + 100))
  const title = normalize(role.title)
  const company = normalize(role.company)
  return Boolean(title && company && context.includes(title) && context.includes(company))
}

function metrics(text: string): Set<string> {
  const matches = text.toLowerCase().match(/[$€£]?\d[\d,]*(?:\.\d+)?(?:%|[kmb]\b)?\+?/gu)
  return new Set(matches?.map((metric) => metric.replaceAll(',', '')))
}

function words(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/\p{L}{4,}/gu))
}

function relatesToBullet(bullet: string, excerpt: string): boolean {
  const sourceMetrics = metrics(excerpt)
  if ([...metrics(bullet)].some((metric) => !sourceMetrics.has(metric))) return false
  const sourceWords = words(excerpt)
  return [...words(bullet)].filter((word) => sourceWords.has(word)).length >= 2
}

/** Match suggestions against the actual selected source text. The model never supplies display text. */
export function verifyEvidenceProposals(
  document: ResumeDocument,
  sources: Source[],
  proposals: EvidenceProposal[]
): EvidenceAnchor[] {
  const seen = new Set<string>()
  const anchors: EvidenceAnchor[] = []
  for (const { role_index, bullet_index, source_number, quote } of proposals) {
    const role = document.experience[role_index]
    const bullet = role?.bullets[bullet_index]
    const source = sources[source_number - 1]
    const key = `${role_index}:${bullet_index}`
    if (!bullet || !source || seen.has(key)) continue
    const text = evidenceSourceExcerpt(source.content_text, sources.length)
    const span = findSourceSpan(
      text,
      quote,
      (start, end) =>
        inRoleContext(text, role, start, end) && relatesToBullet(bullet, text.slice(start, end))
    )
    if (!span) continue
    seen.add(key)
    anchors.push({
      role_index,
      title: role.title,
      company: role.company,
      bullet,
      source_id: source.id,
      ...span,
    })
  }
  return anchors
}

/** Resolve only current, owned sources referenced by this generation. Exact matches also work on legacy rows. */
export function resolveExperienceEvidence(
  document: ResumeDocument,
  sources: Source[],
  sourceIds: string[],
  anchors: EvidenceAnchor[]
): (ResumeSourceExcerpt | null)[][] {
  const eligible = sources.filter((source) => sourceIds.includes(source.id))
  return document.experience.map((role, roleIndex) =>
    role.bullets.map((bullet) => {
      for (const anchor of anchors) {
        if (
          anchor.role_index !== roleIndex ||
          anchor.bullet !== bullet ||
          anchor.title !== role.title ||
          anchor.company !== role.company
        )
          continue
        const source = eligible.find(({ id }) => id === anchor.source_id)
        if (
          !source ||
          anchor.start < 0 ||
          anchor.end <= anchor.start ||
          anchor.end > source.content_text.length ||
          anchor.end - anchor.start > 800
        )
          continue
        const excerpt = source.content_text.slice(anchor.start, anchor.end)
        if (
          inRoleContext(source.content_text, role, anchor.start, anchor.end) &&
          relatesToBullet(bullet, excerpt)
        ) {
          return { source_id: source.id, source_title: source.title || source.file_name, excerpt }
        }
      }

      for (const source of eligible) {
        const text = evidenceSourceExcerpt(source.content_text, sourceIds.length)
        const span = findSourceSpan(text, bullet, (start, end) =>
          inRoleContext(text, role, start, end)
        )
        if (span) {
          return {
            source_id: source.id,
            source_title: source.title || source.file_name,
            excerpt: text.slice(span.start, span.end),
          }
        }
      }
      return null
    })
  )
}
