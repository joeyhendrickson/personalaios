export const ZODIAC_SIGNS = [
  'aries',
  'taurus',
  'gemini',
  'cancer',
  'leo',
  'virgo',
  'libra',
  'scorpio',
  'sagittarius',
  'capricorn',
  'aquarius',
  'pisces',
] as const

export type ZodiacSign = (typeof ZODIAC_SIGNS)[number]

export type ZodiacSource = 'birthdate' | 'explicit_mention' | 'both' | 'conflict' | 'none'

export type ZodiacBirthdate = {
  month: number
  day: number
  year?: number
  iso?: string
}

export type ZodiacResolution = {
  sign: ZodiacSign | null
  source: ZodiacSource
  displayName: string | null
  birthdate: ZodiacBirthdate | null
  mentionedSigns: ZodiacSign[]
  evidence: string[]
}

export const ZODIAC_DISPLAY: Record<ZodiacSign, string> = {
  aries: 'Aries',
  taurus: 'Taurus',
  gemini: 'Gemini',
  cancer: 'Cancer',
  leo: 'Leo',
  virgo: 'Virgo',
  libra: 'Libra',
  scorpio: 'Scorpio',
  sagittarius: 'Sagittarius',
  capricorn: 'Capricorn',
  aquarius: 'Aquarius',
  pisces: 'Pisces',
}

/** Traditional / popular sun-sign associations — not a diagnosis. */
export const ZODIAC_TRAITS: Record<
  ZodiacSign,
  { element: string; modality: string; traits: string[] }
> = {
  aries: {
    element: 'fire',
    modality: 'cardinal',
    traits: ['direct', 'energetic', 'initiative-taking', 'competitive'],
  },
  taurus: {
    element: 'earth',
    modality: 'fixed',
    traits: ['steady', 'sensory', 'loyal', 'values comfort and consistency'],
  },
  gemini: {
    element: 'air',
    modality: 'mutable',
    traits: ['curious', 'verbal', 'adaptable', 'idea-oriented'],
  },
  cancer: {
    element: 'water',
    modality: 'cardinal',
    traits: ['protective', 'emotionally attuned', 'home-oriented', 'nurturing'],
  },
  leo: {
    element: 'fire',
    modality: 'fixed',
    traits: ['warm', 'expressive', 'prideful', 'generous'],
  },
  virgo: {
    element: 'earth',
    modality: 'mutable',
    traits: ['precise', 'helpful', 'analytical', 'improvement-minded'],
  },
  libra: {
    element: 'air',
    modality: 'cardinal',
    traits: ['relational', 'harmony-seeking', 'fair-minded', 'aesthetic'],
  },
  scorpio: {
    element: 'water',
    modality: 'fixed',
    traits: ['intense', 'private', 'perceptive', 'all-or-nothing'],
  },
  sagittarius: {
    element: 'fire',
    modality: 'mutable',
    traits: ['exploratory', 'candid', 'meaning-seeking', 'restless'],
  },
  capricorn: {
    element: 'earth',
    modality: 'cardinal',
    traits: ['ambitious', 'disciplined', 'responsible', 'long-game oriented'],
  },
  aquarius: {
    element: 'air',
    modality: 'fixed',
    traits: ['independent', 'humanitarian', 'unconventional', 'idea-driven'],
  },
  pisces: {
    element: 'water',
    modality: 'mutable',
    traits: ['empathetic', 'imaginative', 'boundary-soft', 'intuitive'],
  },
}

const MONTHS: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
}

const AMBIGUOUS_SIGNS = new Set<ZodiacSign>(['cancer', 'leo', 'virgo', 'aries'])

function titleCaseSign(sign: ZodiacSign): string {
  return ZODIAC_DISPLAY[sign]
}

export function zodiacSignFromMonthDay(month: number, day: number): ZodiacSign | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  if ((month === 3 && day >= 21) || (month === 4 && day <= 19)) return 'aries'
  if ((month === 4 && day >= 20) || (month === 5 && day <= 20)) return 'taurus'
  if ((month === 5 && day >= 21) || (month === 6 && day <= 20)) return 'gemini'
  if ((month === 6 && day >= 21) || (month === 7 && day <= 22)) return 'cancer'
  if ((month === 7 && day >= 23) || (month === 8 && day <= 22)) return 'leo'
  if ((month === 8 && day >= 23) || (month === 9 && day <= 22)) return 'virgo'
  if ((month === 9 && day >= 23) || (month === 10 && day <= 22)) return 'libra'
  if ((month === 10 && day >= 23) || (month === 11 && day <= 21)) return 'scorpio'
  if ((month === 11 && day >= 22) || (month === 12 && day <= 21)) return 'sagittarius'
  if ((month === 12 && day >= 22) || (month === 1 && day <= 19)) return 'capricorn'
  if ((month === 1 && day >= 20) || (month === 2 && day <= 18)) return 'aquarius'
  if ((month === 2 && day >= 19) || (month === 3 && day <= 20)) return 'pisces'
  return null
}

function normalizeYear(year: number): number | undefined {
  if (year < 100) {
    return year >= 30 ? 1900 + year : 2000 + year
  }
  if (year < 1900 || year > 2100) return undefined
  return year
}

function toIso(month: number, day: number, year?: number): string | undefined {
  if (!year) return undefined
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function parseMonthName(raw: string): number | null {
  return MONTHS[raw.toLowerCase()] ?? null
}

function uniqueSigns(signs: ZodiacSign[]): ZodiacSign[] {
  return [...new Set(signs)]
}

function snippetAround(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 40)
  const end = Math.min(text.length, index + length + 40)
  return text.slice(start, end).replace(/\s+/g, ' ').trim()
}

function extractMentionedSigns(text: string): { sign: ZodiacSign; evidence: string }[] {
  const found: { sign: ZodiacSign; evidence: string }[] = []
  const signAlt = ZODIAC_SIGNS.join('|')
  const phrase = new RegExp(
    `(?:i['’]?m|i am|my (?:sun )?sign(?: is)?|sun sign(?: is)?|zodiac(?: sign)?(?: is)?|astrological sign(?: is)?|star sign(?: is)?|born (?:under|as)(?: the sign of)?|as an?)\\s+(?:an?\\s+)?(${signAlt})\\b`,
    'gi'
  )

  for (const match of text.matchAll(phrase)) {
    const sign = match[1]?.toLowerCase() as ZodiacSign | undefined
    if (!sign || !ZODIAC_SIGNS.includes(sign)) continue
    found.push({
      sign,
      evidence: snippetAround(text, match.index ?? 0, match[0].length),
    })
  }

  // Unambiguous sign names still count if they appear near astrology words.
  const astrologyNearby = /zodiac|astrolog|sun sign|star sign|horoscope/i
  if (astrologyNearby.test(text)) {
    for (const sign of ZODIAC_SIGNS) {
      if (AMBIGUOUS_SIGNS.has(sign) && sign !== 'virgo') continue
      const re = new RegExp(`\\b${sign}\\b`, 'gi')
      for (const match of text.matchAll(re)) {
        if (found.some((f) => f.sign === sign)) continue
        found.push({
          sign,
          evidence: snippetAround(text, match.index ?? 0, match[0].length),
        })
      }
    }
  }

  return found
}

function extractBirthdates(text: string): { date: ZodiacBirthdate; evidence: string }[] {
  const found: { date: ZodiacBirthdate; evidence: string }[] = []
  const monthNames = Object.keys(MONTHS).join('|')

  const push = (month: number, day: number, year: number | undefined, evidence: string) => {
    if (month < 1 || month > 12 || day < 1 || day > 31) return
    found.push({
      date: { month, day, year, iso: toIso(month, day, year) },
      evidence,
    })
  }

  const labeledNumeric = new RegExp(
    `(?:born(?: on)?|birthday|date of birth|d\\.?o\\.?b\\.?)\\s*[:\\-]?\\s*(\\d{1,2})[\\/\\-.](\\d{1,2})[\\/\\-.](\\d{2,4})`,
    'gi'
  )
  for (const match of text.matchAll(labeledNumeric)) {
    const a = Number(match[1])
    const b = Number(match[2])
    const year = normalizeYear(Number(match[3]))
    const month = a > 12 ? b : a
    const day = a > 12 ? a : b
    if (b > 12 && a <= 12) {
      push(a, b, year, snippetAround(text, match.index ?? 0, match[0].length))
    } else {
      push(month, day, year, snippetAround(text, match.index ?? 0, match[0].length))
    }
  }

  const labeledIso = new RegExp(
    `(?:born(?: on)?|birthday|date of birth|d\\.?o\\.?b\\.?)\\s*[:\\-]?\\s*(\\d{4})-(\\d{2})-(\\d{2})`,
    'gi'
  )
  for (const match of text.matchAll(labeledIso)) {
    push(
      Number(match[2]),
      Number(match[3]),
      normalizeYear(Number(match[1])),
      snippetAround(text, match.index ?? 0, match[0].length)
    )
  }

  const bornMonthDay = new RegExp(
    `born(?: on)?(?: the)?\\s+(${monthNames})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?`,
    'gi'
  )
  for (const match of text.matchAll(bornMonthDay)) {
    const month = parseMonthName(match[1] || '')
    if (!month) continue
    push(
      month,
      Number(match[2]),
      match[3] ? normalizeYear(Number(match[3])) : undefined,
      snippetAround(text, match.index ?? 0, match[0].length)
    )
  }

  const bornDayMonth = new RegExp(
    `born(?: on)?(?: the)?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?: of)?\\s+(${monthNames})(?:,?\\s*(\\d{4}))?`,
    'gi'
  )
  for (const match of text.matchAll(bornDayMonth)) {
    const month = parseMonthName(match[2] || '')
    if (!month) continue
    push(
      month,
      Number(match[1]),
      match[3] ? normalizeYear(Number(match[3])) : undefined,
      snippetAround(text, match.index ?? 0, match[0].length)
    )
  }

  const birthdayIs = new RegExp(
    `(?:birthday|date of birth)\\s+(?:is|:)?\\s+(${monthNames})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?`,
    'gi'
  )
  for (const match of text.matchAll(birthdayIs)) {
    const month = parseMonthName(match[1] || '')
    if (!month) continue
    push(
      month,
      Number(match[2]),
      match[3] ? normalizeYear(Number(match[3])) : undefined,
      snippetAround(text, match.index ?? 0, match[0].length)
    )
  }

  return found
}

export function detectZodiacFromDocuments(
  documents: Array<{ title?: string | null; file_name?: string | null; content_text: string }>
): ZodiacResolution {
  const mentioned: ZodiacSign[] = []
  const birthSigns: ZodiacSign[] = []
  const evidence: string[] = []
  let birthdate: ZodiacBirthdate | null = null

  for (const doc of documents) {
    const label = doc.title?.trim() || doc.file_name || 'document'
    const text = doc.content_text || ''

    for (const mention of extractMentionedSigns(text)) {
      mentioned.push(mention.sign)
      evidence.push(`${label}: “${mention.evidence}”`)
    }

    for (const hit of extractBirthdates(text)) {
      const sign = zodiacSignFromMonthDay(hit.date.month, hit.date.day)
      if (!sign) continue
      birthSigns.push(sign)
      if (!birthdate) birthdate = hit.date
      const pretty = `${hit.date.month}/${hit.date.day}${hit.date.year ? `/${hit.date.year}` : ''}`
      evidence.push(`${label}: birthdate ${pretty} → ${titleCaseSign(sign)} (“${hit.evidence}”)`)
    }
  }

  const uniqueMentioned = uniqueSigns(mentioned)
  const uniqueBirth = uniqueSigns(birthSigns)

  if (uniqueBirth.length > 1 || uniqueMentioned.length > 1) {
    return {
      sign: null,
      source: 'conflict',
      displayName: null,
      birthdate,
      mentionedSigns: uniqueMentioned,
      evidence,
    }
  }

  if (uniqueBirth.length === 1 && uniqueMentioned.length === 1) {
    if (uniqueBirth[0] === uniqueMentioned[0]) {
      return {
        sign: uniqueBirth[0],
        source: 'both',
        displayName: titleCaseSign(uniqueBirth[0]),
        birthdate,
        mentionedSigns: uniqueMentioned,
        evidence,
      }
    }
    return {
      sign: null,
      source: 'conflict',
      displayName: null,
      birthdate,
      mentionedSigns: uniqueMentioned,
      evidence,
    }
  }

  if (uniqueBirth.length === 1) {
    return {
      sign: uniqueBirth[0],
      source: 'birthdate',
      displayName: titleCaseSign(uniqueBirth[0]),
      birthdate,
      mentionedSigns: uniqueMentioned,
      evidence,
    }
  }

  if (uniqueMentioned.length === 1) {
    return {
      sign: uniqueMentioned[0],
      source: 'explicit_mention',
      displayName: titleCaseSign(uniqueMentioned[0]),
      birthdate,
      mentionedSigns: uniqueMentioned,
      evidence,
    }
  }

  return {
    sign: null,
    source: 'none',
    displayName: null,
    birthdate,
    mentionedSigns: uniqueMentioned,
    evidence,
  }
}

export function describeZodiac(resolution: ZodiacResolution): string {
  if (resolution.source === 'none') {
    return 'No birthdate or astrological sign was found in the saved documents.'
  }
  if (resolution.source === 'conflict') {
    const names = uniqueSigns([
      ...resolution.mentionedSigns,
      ...(resolution.sign ? [resolution.sign] : []),
    ])
      .map(titleCaseSign)
      .join(', ')
    return `Conflicting zodiac clues were found${names ? ` (${names})` : ''}. No single sign was assumed.`
  }
  if (!resolution.sign || !resolution.displayName) {
    return 'No birthdate or astrological sign was found in the saved documents.'
  }
  const traits = ZODIAC_TRAITS[resolution.sign]
  const how =
    resolution.source === 'birthdate'
      ? 'derived from a birthdate in the documents'
      : resolution.source === 'explicit_mention'
        ? 'named in the documents'
        : 'named and also matches a birthdate in the documents'
  return `${resolution.displayName} (${traits.element} / ${traits.modality}), ${how}. Traditional associations: ${traits.traits.join(', ')}.`
}
