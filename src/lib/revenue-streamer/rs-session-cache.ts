import { hashSessionInput, type SessionCacheEnvelope } from '@/lib/ai/session-cache'
import type { RsDetailedPlan, RsRoadmap, RsStream, RsStreamActionPlan } from './types'

export const RS_SESSION_AI_CACHE_KEY = 'session_ai_cache'
export const RS_SESSION_AI_CACHE_VERSION = 1

type RsSessionAiBucket = {
  stream_plans?: Record<string, SessionCacheEnvelope<RsStreamActionPlan>>
  roadmap?: SessionCacheEnvelope<RsRoadmap>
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
  stream: Pick<RsStream, 'id' | 'title' | 'description'>,
  streamText: string
): string {
  return hashSessionInput([stream.id, stream.title, stream.description, streamText.slice(0, 4000)])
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

export function hashRoadmapInput(
  streamIds: string[],
  goalRevenueUsd: number | null,
  goalMonths: number | null,
  streams: RsStream[]
): string {
  const sig = [...streams]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(
      (s) =>
        `${s.id}:${s.difficulty}:${s.probability}:${s.value_score}:${s.estimated_months}:${s.estimated_monthly_revenue_usd}`
    )
    .join('|')
  return hashSessionInput([[...streamIds].sort().join(','), goalRevenueUsd, goalMonths, sig])
}

export function readCachedRoadmap(
  snapshot: Record<string, unknown> | null | undefined,
  inputHash: string
): RsRoadmap | null {
  const bucket = aiBucket(snapshot)
  const entry = bucket.roadmap
  if (!entry || entry.v !== RS_SESSION_AI_CACHE_VERSION || entry.inputHash !== inputHash) {
    return null
  }
  return entry.data
}

export function writeCachedRoadmap(
  snapshot: Record<string, unknown> | null | undefined,
  inputHash: string,
  roadmap: RsRoadmap
): Record<string, unknown> {
  const bucket = aiBucket(snapshot)
  return withBucket(snapshot, {
    ...bucket,
    roadmap: {
      v: RS_SESSION_AI_CACHE_VERSION,
      inputHash,
      cachedAt: new Date().toISOString(),
      data: roadmap,
    },
  })
}

export function hashDetailedPlanInput(
  sessionId: string,
  streamIds: string[],
  roadmap: RsRoadmap | null,
  streams: RsStream[]
): string {
  const sig = [...streams]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((s) => `${s.id}:${s.title}:${s.included_in_plan}`)
    .join('|')
  const roadmapSig = roadmap
    ? roadmap.segments.map((s) => `${s.stream_id}:${s.start_week}:${s.duration_weeks}`).join('|')
    : 'no-roadmap'
  return hashSessionInput([sessionId, [...streamIds].sort().join(','), roadmapSig, sig])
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
