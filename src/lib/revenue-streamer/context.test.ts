import { describe, expect, it } from 'vitest'
import { formatContextForPrompt } from './context'
import type { RsLifeContext } from './types'

describe('formatContextForPrompt', () => {
  it('labels background optional and stays compact', () => {
    const ctx: RsLifeContext = {
      goals: [{ id: '1', title: 'Save $10k', goal_type: 'financial', target_value: 10_000 }],
      projects: [],
      skills: ['teaching'],
      strengths: ['consulting'],
      profile_snippet: 'Builder personality summary.',
    }
    const prompt = formatContextForPrompt(ctx)
    expect(prompt).toContain('OPTIONAL BACKGROUND')
    expect(prompt).toContain('USER WRITE-UP below is the source of truth')
    expect(prompt).toContain('Builder personality')
    expect(prompt.length).toBeLessThan(1200)
  })
})
