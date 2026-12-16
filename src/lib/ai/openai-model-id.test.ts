import { afterEach, describe, expect, it, vi } from 'vitest'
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

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('OpenAI model ids', () => {
  it('defaults chat to gpt-6-luna', () => {
    vi.stubEnv('OPENAI_MODEL', undefined)
    expect(OPENAI_DEFAULT_CHAT_MODEL_ID).toBe('gpt-6-luna')
    expect(resolveOpenAIModelId()).toBe('gpt-6-luna')
  })

  it('defaults the chat fallback to gpt-6-luna when neither model is overridden', () => {
    vi.stubEnv('OPENAI_MODEL', undefined)
    vi.stubEnv('OPENAI_FALLBACK_MODEL', undefined)
    expect(OPENAI_FALLBACK_CHAT_MODEL_ID).toBe('gpt-6-luna')
    expect(resolveOpenAIFallbackModelId()).toBe('gpt-6-luna')
  })

  it('uses gpt-realtime-2.1 for spoken chat', () => {
    vi.stubEnv('OPENAI_REALTIME_MODEL', undefined)
    expect(OPENAI_REALTIME_MODEL_ID).toBe('gpt-realtime-2.1')
    expect(resolveOpenAIRealtimeModelId()).toBe('gpt-realtime-2.1')
  })

  it('uses gpt-image-2.5-sunburst for generated images', () => {
    vi.stubEnv('OPENAI_IMAGE_MODEL', undefined)
    expect(OPENAI_IMAGE_MODEL_ID).toBe('gpt-image-2.5-sunburst')
    expect(resolveOpenAIImageModelId()).toBe('gpt-image-2.5-sunburst')
  })
})
