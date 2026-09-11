import type { AboutMeAttribute } from './attributes'
import type { ZodiacResolution, ZodiacSign, ZodiacSource } from './zodiac'

export type AboutMeRecommendations = {
  books: Array<{ title: string; author: string; why: string }>
  movies: Array<{ title: string; why: string }>
  songs: Array<{ title: string; artist: string; why: string }>
}

export type AboutMePersonalityProfile = {
  personality_summary: string
  traits: string[]
  attributes: AboutMeAttribute[]
  personality_confidence: number
  zodiac_sign: ZodiacSign | null
  zodiac_display: string | null
  zodiac_source: ZodiacSource
  zodiac_notes: string
  birthdate_iso: string | null
  evidence: {
    zodiac: ZodiacResolution
    files: Array<{ id: string; title: string | null; file_name: string }>
  }
}

export type AboutMeStoredProfile = AboutMePersonalityProfile & {
  user_id: string
  document_count: number
  total_words: number
  last_generated_at: string
  created_at?: string
  updated_at?: string
}
