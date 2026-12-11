const PASTE_OPENERS =
  /^(i have the ability to|i could|i can|and charge|charge about|maybe|also|so i)\s+/i

const WORD_SPLIT = /\s+/

function toTitleCasePhrase(s: string): string {
  return s
    .split(WORD_SPLIT)
    .filter(Boolean)
    .map((w) => {
      if (w.length <= 3 && /^[a-z]+$/.test(w)) return w
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
    })
    .join(' ')
}

function truncateAtWord(s: string, max: number): string {
  const trimmed = s.trim()
  if (trimmed.length <= max) return trimmed
  const cut = trimmed.slice(0, max)
  const last = cut.lastIndexOf(' ')
  return (last > 12 ? cut.slice(0, last) : cut).trim()
}

/** True when title looks like raw write-up, not a named offer. */
export function isPasteLikeStreamTitle(title: string, description: string): boolean {
  const t = title.trim()
  const d = description.trim()
  if (t.length < 3) return true
  if (t.length > 58) return true
  if (PASTE_OPENERS.test(t)) return true
  if (/^(and|or|with|which|that)\b/i.test(t)) return true
  const wordCount = t.split(WORD_SPLIT).filter(Boolean).length
  if (wordCount > 11) return true
  if (d.length > 24) {
    const head = d.toLowerCase().slice(0, Math.min(50, d.length))
    const tLow = t.toLowerCase()
    if (head.startsWith(tLow.slice(0, Math.min(40, tLow.length)))) return true
    if (tLow.length > 30 && head.includes(tLow.slice(0, 28))) return true
  }
  return false
}

/** Rule-based title when the model or fallback pasted user prose. */
export function deriveStreamTitleFromText(text: string): string {
  const raw = text.replace(/\s+/g, ' ').trim()
  if (!raw) return 'Revenue stream'

  const lower = raw.toLowerCase()

  if (/subscription|per month per user|per user per month/i.test(raw)) {
    if (/life transformation|coaching/i.test(lower))
      return 'Life Transformation Coaching Subscription'
    if (/airbnb/i.test(lower)) return 'Airbnb Launch & Management Program'
    return 'Membership Subscription'
  }

  if (/workshop/i.test(lower)) {
    if (/airbnb/i.test(lower)) return 'Airbnb Revenue Workshop'
    const topic = raw.match(/talks?\s+about\s+([^,.(]+)/i)?.[1]?.trim()
    if (topic) return `${toTitleCasePhrase(truncateAtWord(topic, 32))} Workshop`
    return 'Paid Workshop'
  }

  if (/talks?|speaking|keynote/i.test(lower)) {
    const topic = raw.match(/talks?\s+about\s+([^,.(]+)/i)?.[1]?.trim()
    if (topic) return `${toTitleCasePhrase(truncateAtWord(topic, 36))} Speaking`
    return 'Paid Speaking'
  }

  if (/freelance|consulting/i.test(lower)) {
    const m = raw.match(/(?:freelance|consulting)\s+([^,.;]{4,40})/i)
    if (m) return `${toTitleCasePhrase(m[1].trim())} Consulting`
    return 'Consulting Services'
  }

  if (/course|ebook|book|guide/i.test(lower)) {
    if (/airbnb/i.test(lower)) return 'Airbnb Guide & Book'
    return 'Digital Product'
  }

  let cleaned = raw.replace(PASTE_OPENERS, '').replace(/^those\s+/i, '')
  cleaned = cleaned.split(/[,.;(]/)[0]?.trim() ?? cleaned
  cleaned = cleaned.replace(/^(give|sell|offer|provide)\s+/i, '')
  return toTitleCasePhrase(truncateAtWord(cleaned, 48)) || 'Revenue stream'
}

export function ensureStreamTitle(title: string, description: string): string {
  const t = title.trim()
  if (!isPasteLikeStreamTitle(t, description)) return t
  const fromDesc = deriveStreamTitleFromText(description || t)
  if (!isPasteLikeStreamTitle(fromDesc, description)) return fromDesc
  return fromDesc || 'Revenue stream'
}
