import { describe, expect, it } from 'vitest'
import {
  hashAnalyzeInput,
  readAnalyzeCache,
  writeAnalyzeCache,
  RS_ANALYZE_CACHE_VERSION,
} from './analyze-cache'
import type { RsLifeContext } from './types'

const ctx: RsLifeContext = {
  goals: [{ id: '1', title: 'Save', goal_type: 'financial' }],
  projects: [],
  skills: ['teaching'],
  strengths: [],
  profile_snippet: 'Consultant',
}

describe('revenue streamer analyze cache', () => {
  it('returns cache when text and context match', () => {
    const text = 'Consulting $12k/mo and rental income.'
    const { textHash, contextHash } = hashAnalyzeInput(text, ctx)
    const snapshot = writeAnalyzeCache(null, {
      textHash,
      contextHash,
      modelId: 'gpt-6-luna',
      recommendedTitle: 'Consulting Retainer',
      portfolioSummary: 'Focus consulting first.',
      drafts: [],
    })
    expect(readAnalyzeCache(snapshot, text, ctx)?.recommendedTitle).toBe('Consulting Retainer')
    expect(readAnalyzeCache(snapshot, text + '  ', ctx)?.recommendedTitle).toBe(
      'Consulting Retainer'
    )
    expect(readAnalyzeCache(snapshot, text + ' extra', ctx)).toBeNull()
  })

  it('hits cache for v2 entry when text matches (ignores old context hash)', () => {
    const text = 'Workshops and consulting'
    const { textHash } = hashAnalyzeInput(text, ctx)
    const snapshot = {
      analyze_cache: {
        v: 2,
        textHash,
        contextHash: 'stale-context-hash',
        modelId: 'gpt-6-luna',
        recommendedTitle: 'Consulting',
        portfolioSummary: 'Focus workshops.',
        drafts: [],
        cachedAt: new Date().toISOString(),
      },
    }
    expect(readAnalyzeCache(snapshot, text, ctx)?.recommendedTitle).toBe('Consulting')
  })
})
