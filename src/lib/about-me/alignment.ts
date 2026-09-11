import { distinctiveThemeWords, type AboutMeAttribute } from './attributes'

export type AlignmentResult = {
  aligned: boolean
  confidence: number
  matchedAttributes: string[]
}

function includesWord(haystack: string, needle: string): boolean {
  if (!needle) return false
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`\\b${escaped}\\b`, 'i').test(haystack)
}

export function scoreAboutMeAlignment(input: {
  userMessage: string
  assistantMessage: string
  attributes: AboutMeAttribute[]
  traits: string[]
  personalitySummary?: string
}): AlignmentResult {
  const blob = `${input.userMessage}\n${input.assistantMessage}`.toLowerCase()
  if (blob.trim().length < 40) {
    return { aligned: false, confidence: 0, matchedAttributes: [] }
  }

  const matched = new Set<string>()
  for (const attr of input.attributes) {
    if (includesWord(blob, attr.name)) matched.add(attr.name)
  }
  for (const trait of input.traits) {
    const name = trait.toLowerCase().trim()
    if (name.length >= 4 && includesWord(blob, name)) matched.add(name)
  }

  const themes = distinctiveThemeWords(input.personalitySummary || '')
  let themeHits = 0
  for (const word of themes) {
    if (includesWord(blob, word)) themeHits += 1
  }

  const attributeHits = matched.size
  const confidence = Math.min(1, attributeHits * 0.28 + Math.min(themeHits, 4) * 0.08)
  const aligned = attributeHits >= 2 || (attributeHits >= 1 && themeHits >= 2)

  return {
    aligned,
    confidence: Math.round(confidence * 100) / 100,
    matchedAttributes: [...matched].slice(0, 8),
  }
}
