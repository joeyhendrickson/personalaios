import { describe, expect, it } from 'vitest'
import { hashSessionInput, readSessionCache, writeSessionCache } from './session-cache'

describe('session-cache', () => {
  it('returns data when hash matches', () => {
    const hash = hashSessionInput(['hello', 1])
    const bucket = writeSessionCache({}, 'analyze', hash, 1, { ok: true })
    expect(readSessionCache<{ ok: boolean }>(bucket, 'analyze', hash, 1)).toEqual({ ok: true })
  })

  it('misses when hash changes', () => {
    const bucket = writeSessionCache({}, 'analyze', hashSessionInput(['a']), 1, { ok: true })
    expect(readSessionCache(bucket, 'analyze', hashSessionInput(['b']), 1)).toBeNull()
  })
})
