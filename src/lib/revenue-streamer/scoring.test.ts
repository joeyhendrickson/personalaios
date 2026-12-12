import { describe, expect, it } from 'vitest'
import { computeStreamScores, scoresWithModelHints } from './scoring'

describe('computeStreamScores', () => {
  it('scores user streams higher likelihood than branches with same revenue', () => {
    const ctx = { goals: [], projects: [], skills: ['writing'], strengths: [], profile_snippet: '' }
    const user = computeStreamScores(
      {
        title: 'Freelance writing',
        description: 'Contract blog posts for B2B SaaS',
        kind: 'service',
        source: 'user',
        estimated_monthly_revenue_usd: 4000,
      },
      ctx
    )
    const branch = computeStreamScores(
      {
        title: 'Writing course',
        description: 'Course packaging the freelance offer',
        kind: 'product',
        source: 'ai_branch',
        estimated_monthly_revenue_usd: 4000,
      },
      ctx
    )
    expect(user.probability).toBeGreaterThan(branch.probability)
    expect(user.value_score).toBeGreaterThanOrEqual(1)
    expect(user.value_score).toBeLessThanOrEqual(10)
  })

  it('uses model hints for strategic analyze scores', () => {
    const ctx = { goals: [], projects: [], skills: [], strengths: [], profile_snippet: '' }
    const base = computeStreamScores(
      {
        title: 'Coaching',
        description: 'Group coaching subscription',
        kind: 'service',
        source: 'user',
        estimated_monthly_revenue_usd: 8000,
      },
      ctx
    )
    const boosted = scoresWithModelHints(base, {
      priorityRank: 1,
      streamCount: 8,
      probabilityHint: 8,
      difficultyHint: 4,
      fitNote: 'Near-term cash and list fit.',
      cluster: 'Digital',
    })
    expect(boosted.probability).toBe(8)
    expect(boosted.difficulty).toBe(4)
    expect(boosted.rationale).toContain('Priority #1')
  })
})
