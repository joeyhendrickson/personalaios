import { describe, expect, it } from 'vitest'
import { scoreAboutMeAlignment } from './alignment'

describe('scoreAboutMeAlignment', () => {
  it('aligns when the conversation reflects stored attributes', () => {
    const result = scoreAboutMeAlignment({
      userMessage: 'I keep playing the long game at work even when it is slow.',
      assistantMessage: 'That steadfast, long-game streak still shows up in how you plan.',
      attributes: [
        { name: 'steadfast', category: 'drive', evidence: 'stayed with the plan', confidence: 0.8 },
        {
          name: 'private',
          category: 'relating',
          evidence: 'keeps a small circle',
          confidence: 0.7,
        },
      ],
      traits: ['long-game oriented', 'disciplined'],
      personalitySummary: 'You are steadfast and long-game oriented in your work.',
    })
    expect(result.aligned).toBe(true)
    expect(result.matchedAttributes).toContain('steadfast')
  })

  it('does not count a short unrelated turn', () => {
    const result = scoreAboutMeAlignment({
      userMessage: 'Hi',
      assistantMessage: 'Hello there.',
      attributes: [{ name: 'steadfast', category: 'drive', evidence: '', confidence: 0.8 }],
      traits: ['curious'],
    })
    expect(result.aligned).toBe(false)
  })
})
