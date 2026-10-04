import 'server-only'

import { createOpenAIClient } from '@/lib/openai'
import { resolveOpenAIModelId } from '@/lib/ai/openai-model-id'
import { logAfterOpenAIRestCall } from '@/lib/ai/usage-logger'
import type { AboutMeAttribute } from './attributes'
import { ABOUT_ME_MODULE_ID } from './constants'
import { LIFESTACKS_NORTH_STAR } from '@/lib/product/north-star'
import type { AboutMeRecommendations } from './types'

export async function generateMyersBriggsAndRecommendations(input: {
  apiKey: string
  userId: string
  personalitySummary: string
  traits: string[]
  attributes: AboutMeAttribute[]
}): Promise<{
  myers_briggs: string
  myers_briggs_rationale: string
  recommendations: AboutMeRecommendations
} | null> {
  const openai = createOpenAIClient(input.apiKey)
  const model = resolveOpenAIModelId()
  const startMs = Date.now()

  try {
    const response = await openai.chat.completions.create({
      model,
      messages: [
        {
          role: 'system',
          content: `${LIFESTACKS_NORTH_STAR} You estimate a Myers-Briggs type and media taste from a user personality profile that has already been confirmed across multiple conversations. Return ONLY JSON. Label MBTI as an informed assumption, not a test result. Prefer picks that support their goals or wellness, not empty consumption.`,
        },
        {
          role: 'user',
          content: `The Advisor has confirmed this profile across 10 aligned conversations.

PROFILE:
${input.personalitySummary}

TRAITS: ${input.traits.join(', ')}
ATTRIBUTES: ${input.attributes.map((a) => `${a.name} (${a.category})`).join(', ')}

Return JSON:
{
  "myers_briggs": "XXXX",
  "myers_briggs_rationale": "2-3 sentences, second person, saying this is an assumption after confirmed interactions",
  "books": [{"title": "", "author": "", "why": ""}],
  "movies": [{"title": "", "why": ""}],
  "songs": [{"title": "", "artist": "", "why": ""}]
}

Give exactly 3 books with titles and authors, 3 movies you are at least 90% confident they would enjoy, and 5 songs with artists. Prefer well-known titles. If you are not that confident, still pick the closest matches and say so in why.`,
        },
      ],
      temperature: 0.4,
      max_tokens: 1200,
      response_format: { type: 'json_object' },
    })

    await logAfterOpenAIRestCall({
      startMs,
      userId: input.userId,
      module: ABOUT_ME_MODULE_ID,
      action: 'unlock_myers_briggs_recommendations',
      route: '/api/about-me/advisor-turn',
      model,
      description:
        'Estimated Myers-Briggs and media recommendations after 10 confirmed Advisor turns.',
      response,
    })

    const parsed = JSON.parse(response.choices[0]?.message?.content || '{}') as Record<
      string,
      unknown
    >
    const myers =
      typeof parsed.myers_briggs === 'string' ? parsed.myers_briggs.trim().toUpperCase() : ''
    if (!/^[EISNTFJP]{4}$/.test(myers)) return null

    const books = Array.isArray(parsed.books) ? parsed.books : []
    const movies = Array.isArray(parsed.movies) ? parsed.movies : []
    const songs = Array.isArray(parsed.songs) ? parsed.songs : []

    return {
      myers_briggs: myers,
      myers_briggs_rationale:
        typeof parsed.myers_briggs_rationale === 'string' ? parsed.myers_briggs_rationale : '',
      recommendations: {
        books: books
          .filter((b): b is Record<string, unknown> => !!b && typeof b === 'object')
          .slice(0, 3)
          .map((b) => ({
            title: String(b.title || ''),
            author: String(b.author || ''),
            why: String(b.why || ''),
          })),
        movies: movies
          .filter((b): b is Record<string, unknown> => !!b && typeof b === 'object')
          .slice(0, 3)
          .map((b) => ({
            title: String(b.title || ''),
            why: String(b.why || ''),
          })),
        songs: songs
          .filter((b): b is Record<string, unknown> => !!b && typeof b === 'object')
          .slice(0, 5)
          .map((b) => ({
            title: String(b.title || ''),
            artist: String(b.artist || ''),
            why: String(b.why || ''),
          })),
      },
    }
  } catch (error) {
    await logAfterOpenAIRestCall({
      startMs,
      userId: input.userId,
      module: ABOUT_ME_MODULE_ID,
      action: 'unlock_myers_briggs_recommendations',
      route: '/api/about-me/advisor-turn',
      model,
      description:
        'Estimated Myers-Briggs and media recommendations after 10 confirmed Advisor turns.',
      status: 'failed',
      error: error instanceof Error ? error.message : 'Unknown error',
    })
    return null
  }
}
