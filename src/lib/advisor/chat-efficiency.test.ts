import { describe, expect, it } from 'vitest'
import { shouldSkipAdvisorRag, truncateAdvisorMessages } from './chat-efficiency'

describe('chat-efficiency', () => {
  it('skips RAG for acknowledgements', () => {
    expect(shouldSkipAdvisorRag('thanks!')).toBe(true)
    expect(shouldSkipAdvisorRag('What should I focus on this week?')).toBe(false)
  })

  it('truncates long history', () => {
    const msgs = Array.from({ length: 40 }, (_, i) => ({
      role: 'user' as const,
      content: `message ${i} ${'x'.repeat(500)}`,
    }))
    expect(truncateAdvisorMessages(msgs).length).toBeLessThanOrEqual(24)
  })
})
