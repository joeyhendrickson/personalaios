import { describe, expect, it } from 'vitest'
import { computeStreamScores } from './scoring'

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
})
