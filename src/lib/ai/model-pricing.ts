/**
 * OpenAI model pricing (USD per 1M tokens). Update when OpenAI publishes new rates.
 * Unknown models: callers should treat cost as null, not throw.
 */

import { OPENAI_DEFAULT_CHAT_MODEL_ID } from '@/lib/ai/openai-model-id'

export type ModelPricing = {
  /** Price per 1M non-cached input (prompt) tokens */
  inputPer1M: number
  /** Price per 1M cached input tokens */
  cachedInputPer1M: number
  /** Price per 1M output (completion) tokens */
  outputPer1M: number
}

/** Keys are canonical model ids (no provider prefix). */
export const OPENAI_MODEL_PRICING_USD_PER_1M: Record<string, ModelPricing> = {
  [OPENAI_DEFAULT_CHAT_MODEL_ID]: {
    inputPer1M: 0.1,
    cachedInputPer1M: 0.01,
    outputPer1M: 0.5,
  },
  'gpt-6.1-sol': {
    inputPer1M: 2.0,
    cachedInputPer1M: 0.1,
    outputPer1M: 10.0,
  },
  'gpt-5.6-luna': {
    inputPer1M: 0.2,
    cachedInputPer1M: 0.02,
    outputPer1M: 1.2,
  },
  'gpt-6-luna': {
    inputPer1M: 0.1,
    cachedInputPer1M: 0.01,
    outputPer1M: 0.5,
  },
  'gpt-5.6-terra': {
    inputPer1M: 2.0,
    cachedInputPer1M: 0.2,
    outputPer1M: 12.0,
  },
  'gpt-5-nano': {
    inputPer1M: 0.05,
    cachedInputPer1M: 0.005,
    outputPer1M: 0.4,
  },
  'gpt-4o': {
    inputPer1M: 2.5,
    cachedInputPer1M: 1.25,
    outputPer1M: 10.0,
  },
  'gpt-4o-mini': {
    inputPer1M: 0.15,
    cachedInputPer1M: 0.075,
    outputPer1M: 0.6,
  },
  'gpt-4-turbo': {
    inputPer1M: 10.0,
    cachedInputPer1M: 5.0,
    outputPer1M: 30.0,
  },
  'gpt-3.5-turbo': {
    inputPer1M: 0.5,
    cachedInputPer1M: 0.25,
    outputPer1M: 1.5,
  },
  o1: {
    inputPer1M: 15.0,
    cachedInputPer1M: 7.5,
    outputPer1M: 60.0,
  },
  'o1-mini': {
    inputPer1M: 3.0,
    cachedInputPer1M: 1.5,
    outputPer1M: 12.0,
  },
}

export function stripOpenAIModelId(model: string): string {
  const m = model.trim()
  if (m.includes('/')) return m.split('/').pop() || m
  return m
}

export function getOpenAIModelPricing(model: string): ModelPricing | null {
  const id = stripOpenAIModelId(model).toLowerCase()
  return OPENAI_MODEL_PRICING_USD_PER_1M[id] ?? null
}

/** Standard GPT-6.1 Sol API rates used by the user-facing AI usage feature. */
export const SOL_INPUT_USD_PER_1M = 2
export const SOL_OUTPUT_USD_PER_1M = 10

/**
 * Price logged tokens at GPT-6.1 Sol standard rates:
 * $2.00 / 1M input and $10.00 / 1M output.
 * If only total_tokens is present, treat that total as input.
 */
export function estimateSolTokenCostUsd(
  inputTokens?: number | null,
  outputTokens?: number | null,
  totalTokens?: number | null
): number {
  let input = Math.max(0, Math.floor(Number(inputTokens) || 0))
  const output = Math.max(0, Math.floor(Number(outputTokens) || 0))
  if (input === 0 && output === 0) {
    input = Math.max(0, Math.floor(Number(totalTokens) || 0))
  }
  const raw = (input * SOL_INPUT_USD_PER_1M + output * SOL_OUTPUT_USD_PER_1M) / 1_000_000
  return Math.round(raw * 1_000_000) / 1_000_000
}

/**
 * estimatedCost =
 *   regularInput * inputPer1M / 1e6
 * + cachedInput * cachedInputPer1M / 1e6
 * + output * outputPer1M / 1e6
 * regularInput = max(inputTokens - cachedInputTokens, 0)
 */
export function estimateOpenAICostUsd(
  model: string,
  inputTokens: number | null | undefined,
  outputTokens: number | null | undefined,
  cachedInputTokens?: number | null | undefined
): number | null {
  const pricing = getOpenAIModelPricing(model)
  if (!pricing) return null
  const inTok = Math.max(0, Math.floor(Number(inputTokens) || 0))
  const cached = Math.max(0, Math.floor(Number(cachedInputTokens) || 0))
  const outTok = Math.max(0, Math.floor(Number(outputTokens) || 0))
  const regularInput = Math.max(inTok - cached, 0)
  const raw =
    (regularInput * pricing.inputPer1M) / 1_000_000 +
    (cached * pricing.cachedInputPer1M) / 1_000_000 +
    (outTok * pricing.outputPer1M) / 1_000_000
  return Math.round(raw * 1_000_000) / 1_000_000
}
