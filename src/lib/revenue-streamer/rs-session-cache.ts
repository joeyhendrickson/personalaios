import { hashSessionInput, type SessionCacheEnvelope } from '@/lib/ai/session-cache'
import type { RsDetailedPlan, RsStream, RsStreamActionPlan } from './types'

export const RS_SESSION_AI_CACHE_KEY = 'session_ai_cache'
export const RS_SESSION_AI_CACHE_VERSION = 1

type RsSessionAiBucket = {
  stream_plans?: Record<string, SessionCacheEnvelope<RsStreamActionPlan>>
  detailed_plan?: SessionCacheEnvelope<RsDetailedPlan>
}

function aiBucket(snapshot: Record<string, unknown> | null | undefined): RsSessionAiBucket {
  if (!snapshot || typeof snapshot !== 'object') return {}
  const raw = snapshot[RS_SESSION_AI_CACHE_KEY]
  return raw && typeof raw === 'object' ? (raw as RsSessionAiBucket) : {}
}

function withBucket(
  snapshot: Record<string, unknown> | null | undefined,
  bucket: RsSessionAiBucket
): Record<string, unknown> {
  const base = snapshot && typeof snapshot === 'object' ? { ...snapshot } : {}
  return { ...base, [RS_SESSION_AI_CACHE_KEY]: bucket }
}

export function hashStreamPlanInput(
  stream: Pick<RsStream, 'id' | 'title' | 'description' | 'difficulty'>,
  streamText: string
): string {
  return hashSessionInput([
    'rs-stream-plan-v2',
    stream.id,
    stream.title,
    stream.description,
    stream.difficulty,
    streamText.slice(0, 2500),
  ])
}

export function readCachedStreamPlan(
  snapshot: Record<string, unknown> | null | undefined,
  streamId: string,
  inputHash: string
): RsStreamActionPlan | null {
  const bucket = aiBucket(snapshot)
  const entry = bucket.stream_plans?.[streamId]
  if (!entry || entry.v !== RS_SESSION_AI_CACHE_VERSION || entry.inputHash !== inputHash) {
    return null
  }
  return entry.data
}

export function writeCachedStreamPlan(
  snapshot: Record<string, unknown> | null | undefined,
  streamId: string,
  inputHash: string,
  plan: RsStreamActionPlan
): Record<string, unknown> {
  const bucket = aiBucket(snapshot)
  const stream_plans = { ...(bucket.stream_plans ?? {}) }
  stream_plans[streamId] = {
    v: RS_SESSION_AI_CACHE_VERSION,
    inputHash,
    cachedAt: new Date().toISOString(),
    data: plan,
  }
  return withBucket(snapshot, { ...bucket, stream_plans })
}

export function readCachedDetailedPlan(
  snapshot: Record<string, unknown> | null | undefined,
  inputHash: string
): RsDetailedPlan | null {
  const bucket = aiBucket(snapshot)
  const entry = bucket.detailed_plan
  if (!entry || entry.v !== RS_SESSION_AI_CACHE_VERSION || entry.inputHash !== inputHash) {
    return null
  }
  return entry.data
}

export function writeCachedDetailedPlan(
  snapshot: Record<string, unknown> | null | undefined,
  inputHash: string,
  plan: RsDetailedPlan
): Record<string, unknown> {
  const bucket = aiBucket(snapshot)
  return withBucket(snapshot, {
    ...bucket,
    detailed_plan: {
      v: RS_SESSION_AI_CACHE_VERSION,
      inputHash,
      cachedAt: new Date().toISOString(),
      data: plan,
    },
  })
}
