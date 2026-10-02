import { describe, expect, it } from 'vitest'
import {
  OPENAI_DEFAULT_CHAT_MODEL_ID,
  OPENAI_FALLBACK_CHAT_MODEL_ID,
  OPENAI_IMAGE_MODEL_ID,
  OPENAI_REALTIME_MODEL_ID,
  resolveOpenAIFallbackModelId,
  resolveOpenAIImageModelId,
  resolveOpenAIModelId,
  resolveOpenAIRealtimeModelId,
} from './openai-model-id'

describe('OpenAI model ids', () => {
  it('defaults chat to gpt-6.1-sol', () => {
    expect(OPENAI_DEFAULT_CHAT_MODEL_ID).toBe('gpt-6.1-sol')
    const previous = process.env.OPENAI_MODEL
    delete process.env.OPENAI_MODEL
    expect(resolveOpenAIModelId()).toBe('gpt-6.1-sol')
    if (previous !== undefined) process.env.OPENAI_MODEL = previous
  })

  it('uses gpt-6.1-sol for generative fallbacks as well', () => {
    const previous = process.env.OPENAI_FALLBACK_MODEL
    delete process.env.OPENAI_FALLBACK_MODEL
    expect(OPENAI_FALLBACK_CHAT_MODEL_ID).toBe('gpt-6.1-sol')
    expect(resolveOpenAIFallbackModelId()).toBe('gpt-6.1-sol')
    if (previous !== undefined) process.env.OPENAI_FALLBACK_MODEL = previous
  })

  it('uses gpt-realtime-2.1 for spoken chat', () => {
    expect(OPENAI_REALTIME_MODEL_ID).toBe('gpt-realtime-2.1')
    expect(resolveOpenAIRealtimeModelId()).toBe('gpt-realtime-2.1')
  })

  it('uses gpt-image-2.5-sunburst for generated images', () => {
    expect(OPENAI_IMAGE_MODEL_ID).toBe('gpt-image-2.5-sunburst')
    const previous = process.env.OPENAI_IMAGE_MODEL
    delete process.env.OPENAI_IMAGE_MODEL
    expect(resolveOpenAIImageModelId()).toBe('gpt-image-2.5-sunburst')
    if (previous !== undefined) process.env.OPENAI_IMAGE_MODEL = previous
  })
})
