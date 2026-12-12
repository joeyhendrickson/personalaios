import { createHash } from 'crypto'
import type { RsLifeContext } from './types'
import type { AnalyzeStreamDraft } from './types'

/** Bump when analyze prompt/schema or cache key strategy changes. */
export const RS_ANALYZE_CACHE_VERSION = 3

export type RsAnalyzeCachePayload = {
  v: number
  textHash: string
  /** Legacy; v3 matches on textHash only so re-analyze is free when write-up is unchanged. */
  contextHash?: string
  modelId: string
  recommendedTitle: string
  portfolioSummary: string
  drafts: AnalyzeStreamDraft[]
  cachedAt: string
}

export function hashAnalyzeInput(
  streamText: string,
  _ctx?: RsLifeContext
): {
  textHash: string
  contextHash: string
} {
  const normalized = streamText.trim().replace(/\s+/g, ' ')
  const textHash = createHash('sha256').update(normalized).digest('hex').slice(0, 20)
  /** Kept for logging only — does not invalidate session cache in v3. */
  const contextHash = 'v3-write-up-only'
  return { textHash, contextHash }
}

function isAnalyzeCachePayload(raw: unknown): raw is RsAnalyzeCachePayload {
  if (!raw || typeof raw !== 'object') return false
  const o = raw as Record<string, unknown>
  const v = o.v
  return (
    (v === RS_ANALYZE_CACHE_VERSION || v === 2) &&
    typeof o.textHash === 'string' &&
    typeof o.recommendedTitle === 'string' &&
    Array.isArray(o.drafts)
  )
}

export function readAnalyzeCache(
  contextSnapshot: Record<string, unknown> | null | undefined,
  streamText: string,
  ctx: RsLifeContext
): RsAnalyzeCachePayload | null {
  if (!contextSnapshot || typeof contextSnapshot !== 'object') return null
  const raw = contextSnapshot.analyze_cache
  if (!isAnalyzeCachePayload(raw)) return null
  const { textHash } = hashAnalyzeInput(streamText, ctx)
  if (raw.v === RS_ANALYZE_CACHE_VERSION) {
    if (raw.textHash !== textHash) return null
    return { ...raw, v: RS_ANALYZE_CACHE_VERSION }
  }
  // v2: ignore contextHash mismatch — same write-up should hit cache
  if (raw.v === 2 && raw.textHash === textHash) {
    return { ...raw, v: RS_ANALYZE_CACHE_VERSION }
  }
  return null
}

export function writeAnalyzeCache(
  existingSnapshot: Record<string, unknown> | null | undefined,
  payload: Omit<RsAnalyzeCachePayload, 'v' | 'cachedAt'>
): Record<string, unknown> {
  const base =
    existingSnapshot && typeof existingSnapshot === 'object' ? { ...existingSnapshot } : {}
  const entry: RsAnalyzeCachePayload = {
    v: RS_ANALYZE_CACHE_VERSION,
    cachedAt: new Date().toISOString(),
    ...payload,
  }
  return { ...base, analyze_cache: entry }
}
