/**
 * Shared limits and debounce windows for token-efficient production behavior.
 * See docs/internal/LESSONS_LEARNED_TOKEN_USE.md
 */

/** Default chat / structured generation model (cheap, high-volume). Override with OPENAI_MODEL. */
export const TOKEN_EFFICIENT_DEFAULT_MODEL_ID = 'gpt-6-luna' as const

/** Max characters in Advisor systemContext before truncation (keeps prompt-cache segments smaller). */
export const MAX_ADVISOR_SYSTEM_CONTEXT_CHARS = 48_000

/** Multi-pass RAG: never more than this many retrieval passes per message. */
export const ADVISOR_RAG_MAX_PASSES = 2

/** Skip full user context rebuild if cache is newer than this (minutes). */
export const FULL_CONTEXT_REFRESH_DEBOUNCE_MINUTES = 24 * 60

/** Background triggers (save, sync) use a shorter debounce than manual advisor-open. */
export const BACKGROUND_CONTEXT_REFRESH_DEBOUNCE_MINUTES = 30
