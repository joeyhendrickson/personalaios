/**
 * Default OpenAI model for all generative / predictive text (chat, analysis, forecasts):
 * `gpt-6-luna` (token-efficient). Override with env **`OPENAI_MODEL`**.
 *
 * Spoken chat (mic / TTS) uses **`gpt-realtime-2.1`**.
 * All image generation and edits use **`gpt-image-2.5-sunburst`**.
 * Embeddings stay on the embedding models.
 *
 * If the API returns **`model_not_found`**, this key is tied to your OpenAI **Project** (the id in the
 * error): that project is not allowed to use this model yet — fix in OpenAI (org/plan, model access,
 * or a key from a project that has GPT-6.1 Sol enabled), not in this repo.
 *
 * Sol rejects custom `temperature` / `top_p` and Chat Completions `max_tokens`.
 * `createOpenAIClient` and `defaultOpenaiModel` strip or rewrite those fields.
 */
import { TOKEN_EFFICIENT_DEFAULT_MODEL_ID } from '@/lib/ai/token-efficiency-constants'

export const OPENAI_DEFAULT_CHAT_MODEL_ID = TOKEN_EFFICIENT_DEFAULT_MODEL_ID
/** Revenue Streamer — override with REVENUE_STREAMER_MODEL only if needed. */
export const REVENUE_STREAMER_ANALYZE_MODEL_ID = OPENAI_DEFAULT_CHAT_MODEL_ID
export const OPENAI_FALLBACK_CHAT_MODEL_ID = OPENAI_DEFAULT_CHAT_MODEL_ID
export const OPENAI_REALTIME_MODEL_ID = 'gpt-realtime-2.1' as const
export const OPENAI_IMAGE_MODEL_ID = 'gpt-image-2.5-sunburst' as const

export function resolveOpenAIModelId(): string {
  return process.env.OPENAI_MODEL?.trim() || OPENAI_DEFAULT_CHAT_MODEL_ID
}

export function resolveRevenueStreamerAnalyzeModelId(): string {
  return process.env.REVENUE_STREAMER_MODEL?.trim() || REVENUE_STREAMER_ANALYZE_MODEL_ID
}

export function resolveOpenAIFallbackModelId(): string {
  return process.env.OPENAI_FALLBACK_MODEL?.trim() || resolveOpenAIModelId()
}

export function resolveOpenAIRealtimeModelId(): string {
  return process.env.OPENAI_REALTIME_MODEL?.trim() || OPENAI_REALTIME_MODEL_ID
}

export function resolveOpenAIImageModelId(): string {
  return process.env.OPENAI_IMAGE_MODEL?.trim() || OPENAI_IMAGE_MODEL_ID
}
