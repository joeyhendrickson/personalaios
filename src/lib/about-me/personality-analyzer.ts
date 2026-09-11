import 'server-only'

import OpenAI from 'openai'
import { resolveOpenAIModelId } from '@/lib/ai/openai-model-id'
import { logAfterOpenAIRestCall } from '@/lib/ai/usage-logger'
import { ABOUT_ME_MODULE_ID } from './constants'
import type { AboutMePersonalityProfile } from './types'
import {
  ZODIAC_TRAITS,
  describeZodiac,
  detectZodiacFromDocuments,
  type ZodiacResolution,
} from './zodiac'

type AboutMeDoc = {
  id: string
  source_type: string
  title?: string | null
  file_name: string
  content_text: string
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null
}

function strArray(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  return v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 12)
}

export function buildDeterministicPersonalityProfile(
  documents: AboutMeDoc[],
  zodiac: ZodiacResolution = detectZodiacFromDocuments(documents)
): AboutMePersonalityProfile {
  const files = documents.map((d) => ({
    id: d.id,
    title: d.title ?? null,
    file_name: d.file_name,
  }))
  const fileList = files
    .map(
      (f) => `• ${f.title && f.title !== f.file_name ? `${f.title} (${f.file_name})` : f.file_name}`
    )
    .join('\n')

  const zodiacNotes = describeZodiac(zodiac)
  const traits = zodiac.sign ? [...ZODIAC_TRAITS[zodiac.sign].traits] : []

  const summaryParts = [
    `This reading is based on ${documents.length} saved About Me file${documents.length === 1 ? '' : 's'} that stay in your account and are indexed for the Advisor.`,
    zodiacNotes,
  ]

  if (zodiac.sign) {
    summaryParts.push(
      `If that sign fits the documents, treat those traditional ${zodiac.displayName} associations as a loose lens — not a verdict — and weigh them against what you actually wrote.`
    )
  } else {
    summaryParts.push(
      'Without a birthdate or named sign, this summary stays with the life details in your files rather than astrology.'
    )
  }

  if (fileList) {
    summaryParts.push(`Files used:\n${fileList}`)
  }

  return {
    personality_summary: summaryParts.join('\n\n'),
    traits,
    zodiac_sign: zodiac.sign,
    zodiac_display: zodiac.displayName,
    zodiac_source: zodiac.source,
    zodiac_notes: zodiacNotes,
    birthdate_iso: zodiac.birthdate?.iso ?? null,
    evidence: { zodiac, files },
  }
}

export class AboutMePersonalityAnalyzer {
  private openai: OpenAI

  constructor(
    apiKey: string,
    private usageCtx?: { userId: string; route: string }
  ) {
    this.openai = new OpenAI({ apiKey })
  }

  async analyze(documents: AboutMeDoc[]): Promise<AboutMePersonalityProfile> {
    const zodiac = detectZodiacFromDocuments(documents)
    const fallback = buildDeterministicPersonalityProfile(documents, zodiac)
    const combined = documents
      .map((d, i) => {
        const label = d.title?.trim() || d.file_name
        return `[File ${i + 1} — ${d.source_type} — ${label}]\n${d.content_text.slice(0, 5000)}`
      })
      .join('\n\n---\n\n')

    const model = resolveOpenAIModelId()
    const startMs = Date.now()

    try {
      const response = await this.openai.chat.completions.create({
        model,
        messages: [
          {
            role: 'system',
            content:
              'You summarize a person from documents they uploaded about their own life. Return ONLY valid JSON. Never invent a birthdate or zodiac sign. Astrology is optional color, not fact.',
          },
          {
            role: 'user',
            content: `Write a personality summary from ONLY these user-uploaded documents.

Return JSON with this exact shape:
{
  "personality_summary": "2-5 short paragraphs, second person (you). Ground claims in the documents. If zodiac is available, weave traditional associations as a loose lens and say they come from popular astrology, not proof.",
  "traits": ["4-8 short trait phrases grounded in the documents"],
  "zodiac_notes": "one or two sentences about whether a sign could be determined and how you used it"
}

ZODIAC DETECTION (authoritative — do not override):
${JSON.stringify(
  {
    sign: zodiac.displayName,
    source: zodiac.source,
    notes: describeZodiac(zodiac),
    evidence: zodiac.evidence,
    traditional_associations: zodiac.sign ? ZODIAC_TRAITS[zodiac.sign] : null,
  },
  null,
  2
)}

Rules:
- If source is "none", say no birthdate or sign was found. Do not guess a sign.
- If source is "conflict", say the clues disagree and do not pick a sign.
- If a sign is present, broadly relate assumed traits using the provided traditional associations, and only where they reasonably fit the documents.
- Do not mention files the user did not upload.

DOCUMENTS:
${combined}`,
          },
        ],
        temperature: 0.4,
        max_tokens: 1400,
        response_format: { type: 'json_object' },
      })

      if (this.usageCtx) {
        await logAfterOpenAIRestCall({
          startMs,
          userId: this.usageCtx.userId,
          module: ABOUT_ME_MODULE_ID,
          action: 'analyze_personality_profile',
          route: this.usageCtx.route,
          model,
          description: 'Generated About Me personality and zodiac summary from saved documents.',
          response,
        })
      }

      const raw = response.choices[0]?.message?.content || '{}'
      const parsed = JSON.parse(raw) as Record<string, unknown>
      const summary = str(parsed.personality_summary)
      if (!summary) return fallback

      return {
        ...fallback,
        personality_summary: summary,
        traits: strArray(parsed.traits).length ? strArray(parsed.traits) : fallback.traits,
        zodiac_notes: str(parsed.zodiac_notes) || fallback.zodiac_notes,
      }
    } catch (error) {
      if (this.usageCtx) {
        await logAfterOpenAIRestCall({
          startMs,
          userId: this.usageCtx.userId,
          module: ABOUT_ME_MODULE_ID,
          action: 'analyze_personality_profile',
          route: this.usageCtx.route,
          model,
          description: 'Generated About Me personality and zodiac summary from saved documents.',
          status: 'failed',
          error: error instanceof Error ? error.message : 'Unknown error',
        })
      }
      throw error
    }
  }
}
