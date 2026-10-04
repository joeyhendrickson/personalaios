import OpenAI from 'openai'
import { openaiFetchWithoutUnsupportedSampling } from '@/lib/ai/openai-sampling'
import { env } from './env'

let cachedClient: OpenAI | null = null

/** OpenAI Node client that drops Sol-unsupported sampling (temperature, top_p, max_tokens). */
export function createOpenAIClient(apiKey?: string | null): OpenAI {
  const key = apiKey?.trim() || env.OPENAI_API_KEY?.trim()
  if (!key) {
    throw new Error('OpenAI API key not configured')
  }
  return new OpenAI({
    apiKey: key,
    fetch: openaiFetchWithoutUnsupportedSampling(),
  })
}

/** Lazy OpenAI client — do not instantiate at module load (breaks `next build` without env). */
export function getOpenAIClient(): OpenAI {
  if (!cachedClient) {
    cachedClient = createOpenAIClient()
  }
  return cachedClient
}
