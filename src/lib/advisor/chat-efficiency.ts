import {
  ADVISOR_MAX_CHAT_HISTORY_CHARS,
  ADVISOR_MAX_CHAT_MESSAGES,
} from '@/lib/ai/token-efficiency-constants'

type ChatMessage = { role: 'user' | 'assistant' | 'system'; content: string }

const TRIVIAL_USER_MESSAGE =
  /^(thanks?|thank you|ok(?:ay)?|yes|no|yep|nope|got it|cool|great|sure|sounds good|perfect|awesome)\.?!?$/i

/** Skip Pinecone + multi-pass when the user is not asking for new data. */
export function shouldSkipAdvisorRag(lastUserMessage: string): boolean {
  const t = lastUserMessage.trim()
  if (!t) return true
  if (t.length < 18 && !t.includes('?')) return true
  if (TRIVIAL_USER_MESSAGE.test(t)) return true
  return false
}

/** Keep recent turns only — full history on every message is the main chat cost driver. */
export function truncateAdvisorMessages(
  messages: ChatMessage[],
  maxMessages = ADVISOR_MAX_CHAT_MESSAGES,
  maxChars = ADVISOR_MAX_CHAT_HISTORY_CHARS
): ChatMessage[] {
  let slice = messages.length > maxMessages ? messages.slice(-maxMessages) : [...messages]
  let total = slice.reduce((n, m) => n + m.content.length, 0)
  while (total > maxChars && slice.length > 2) {
    slice = slice.slice(1)
    total = slice.reduce((n, m) => n + m.content.length, 0)
  }
  return slice
}
