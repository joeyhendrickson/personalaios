import 'server-only'

import { createAdminClient } from '@/lib/supabaseAdmin'
import { embedText } from '@/lib/ai/embeddings'
import { queryAdvisorVectors } from './client'
import {
  DEFAULT_TOP_K,
  isAdvisorRagEnabled,
  MAX_RETRIEVED_IN_PROMPT,
  STRONG_MATCH_SCORE,
} from './config'
import { isAdvisorUserId } from './user-scope'
import type { AdvisorRetrievedChunk, AdvisorVectorRetrieveResult } from './types'
import {
  retrieveAdvisorEvidenceMultiPass,
  type MultiPassRetrievalResult,
} from './multi-pass-retrieve'
import { shouldUpgradeToMultiPass } from './should-upgrade-multipass'
import { ADVISOR_RAG_MAX_PASSES } from '@/lib/ai/token-efficiency-constants'

async function logRetrieveEvent(input: {
  userId: string
  status: string
  chunksRetrieved: number
  latencyMs: number
  errorMessage?: string
}) {
  try {
    const supabase = createAdminClient()
    await supabase.from('advisor_rag_events').insert({
      user_id: input.userId,
      event_type: 'retrieve',
      status: input.status,
      chunks_retrieved: input.chunksRetrieved,
      latency_ms: input.latencyMs,
      error_message: input.errorMessage ?? null,
    })
  } catch {
    // non-blocking
  }
}

export async function retrieveAdvisorEvidence(input: {
  userId: string
  question: string
  moduleIds?: string[]
}): Promise<AdvisorVectorRetrieveResult> {
  const start = Date.now()

  if (!isAdvisorRagEnabled() || !input.question.trim() || !isAdvisorUserId(input.userId)) {
    return { chunks: [], usedRag: false, latencyMs: Date.now() - start, indexFresh: false }
  }

  let indexAgeHours: number | undefined
  let indexFresh = false

  try {
    const supabase = createAdminClient()
    const { data: cacheRow } = await supabase
      .from('user_context_cache')
      .select('last_vector_index_at, vector_index_status, vector_chunk_count')
      .eq('user_id', input.userId)
      .single()

    if (cacheRow?.last_vector_index_at) {
      indexAgeHours =
        (Date.now() - new Date(cacheRow.last_vector_index_at as string).getTime()) /
        (1000 * 60 * 60)
      indexFresh = indexAgeHours <= 24 && cacheRow.vector_index_status === 'success'
    }
    const queryVector = await embedText(input.question)
    if (!queryVector) {
      return {
        chunks: [],
        usedRag: false,
        latencyMs: Date.now() - start,
        indexFresh,
        indexAgeHours,
      }
    }

    const matches = await queryAdvisorVectors(
      input.userId,
      queryVector,
      DEFAULT_TOP_K,
      input.moduleIds
    )

    const chunks: AdvisorRetrievedChunk[] = matches
      .slice(0, MAX_RETRIEVED_IN_PROMPT)
      .map((m, i) => ({
        chunkId: m.chunkId,
        label: m.label,
        moduleId: m.moduleId,
        sourceType: m.sourceType as AdvisorRetrievedChunk['sourceType'],
        preview: m.preview || m.label,
        score: m.score,
        includedInPrompt: i < MAX_RETRIEVED_IN_PROMPT && m.score >= 0.5,
      }))

    const latencyMs = Date.now() - start
    await logRetrieveEvent({
      userId: input.userId,
      status: 'success',
      chunksRetrieved: chunks.filter((c) => c.includedInPrompt).length,
      latencyMs,
    })

    return {
      chunks,
      usedRag: chunks.some((c) => c.includedInPrompt),
      latencyMs,
      indexFresh,
      indexAgeHours,
    }
  } catch (e) {
    const latencyMs = Date.now() - start
    const errMsg = e instanceof Error ? e.message : 'Retrieve failed'
    await logRetrieveEvent({
      userId: input.userId,
      status: 'failed',
      chunksRetrieved: 0,
      latencyMs,
      errorMessage: errMsg,
    })
    return { chunks: [], usedRag: false, latencyMs, indexFresh, indexAgeHours }
  }
}

export function countStrongMatches(chunks: AdvisorRetrievedChunk[]): number {
  return chunks.filter((c) => c.includedInPrompt && c.score >= STRONG_MATCH_SCORE).length
}

/**
 * Smart retrieval: single-pass first. Extra passes only if the first pass found
 * usable but weak chunks. RAG failures never throw — the advisor still answers.
 */
export async function retrieveAdvisorEvidenceSmart(input: {
  userId: string
  question: string
  moduleIds?: string[]
  forceMultiPass?: boolean
  confidenceThreshold?: number
}): Promise<AdvisorVectorRetrieveResult | MultiPassRetrievalResult> {
  const empty: AdvisorVectorRetrieveResult = {
    chunks: [],
    usedRag: false,
    latencyMs: 0,
    indexFresh: false,
  }

  try {
    if (!isAdvisorRagEnabled() || !isAdvisorUserId(input.userId)) return empty

    const confidenceThreshold = input.confidenceThreshold ?? 0.8

    if (input.forceMultiPass) {
      try {
        return await retrieveAdvisorEvidenceMultiPass({
          userId: input.userId,
          question: input.question,
          moduleIds: input.moduleIds,
          maxPasses: ADVISOR_RAG_MAX_PASSES,
          confidenceThreshold,
        })
      } catch (error) {
        console.error('[Smart RAG] Forced multi-pass failed:', error)
        return empty
      }
    }

    const singlePassResult = await retrieveAdvisorEvidence({
      userId: input.userId,
      question: input.question,
      moduleIds: input.moduleIds,
    })

    if (!shouldUpgradeToMultiPass(singlePassResult, confidenceThreshold)) {
      return singlePassResult
    }

    console.log('[Smart RAG] Weak first pass. Upgrading to multi-pass.')

    try {
      return await retrieveAdvisorEvidenceMultiPass({
        userId: input.userId,
        question: input.question,
        moduleIds: input.moduleIds,
        maxPasses: ADVISOR_RAG_MAX_PASSES,
        confidenceThreshold,
      })
    } catch (error) {
      console.error('[Smart RAG] Multi-pass failed; using single-pass result:', error)
      return singlePassResult
    }
  } catch (error) {
    console.error('[Smart RAG] Retrieval failed; continuing without RAG:', error)
    return empty
  }
}
