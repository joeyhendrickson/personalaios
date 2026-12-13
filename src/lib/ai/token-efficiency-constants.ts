/**
 * Shared limits and debounce windows for token-efficient production behavior.
 * See docs/internal/LESSONS_LEARNED_TOKEN_USE.md
 */

/** Default chat / structured generation model (cheap, high-volume). Override with OPENAI_MODEL. */
export const TOKEN_EFFICIENT_DEFAULT_MODEL_ID = 'gpt-6-luna' as const

/** Max characters of user context blob in Advisor system prompt (after static prefix). */
export const MAX_ADVISOR_SYSTEM_CONTEXT_CHARS = 36_000

/** Max chat messages sent to /api/chat per request (recent turns only). */
export const ADVISOR_MAX_CHAT_MESSAGES = 24

/** Max total characters of chat history sent per Advisor request. */
export const ADVISOR_MAX_CHAT_HISTORY_CHARS = 14_000

/** Default max completion tokens for Advisor (raise when user asks for more detail). */
export const ADVISOR_MAX_OUTPUT_TOKENS_DEFAULT = 900

export const ADVISOR_MAX_OUTPUT_TOKENS_DETAILED = 2_000

/** Multi-pass RAG: never more than this many retrieval passes per message. */
export const ADVISOR_RAG_MAX_PASSES = 2

/** Skip full user context rebuild if cache is newer than this (minutes). */
export const FULL_CONTEXT_REFRESH_DEBOUNCE_MINUTES = 24 * 60

/** Background triggers (save, sync) use a shorter debounce than manual advisor-open. */
export const BACKGROUND_CONTEXT_REFRESH_DEBOUNCE_MINUTES = 30
