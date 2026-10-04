import { describe, expect, it } from 'vitest'
import {
  openaiModelAllowsCustomSampling,
  stripUnsupportedOpenAISamplingBody,
} from './openai-sampling'

describe('openai sampling', () => {
  it('strips non-default temperature for Sol', () => {
    const result = stripUnsupportedOpenAISamplingBody(
      JSON.stringify({ model: 'gpt-6.1-sol', temperature: 0.7, messages: [] })
    )
    expect(result.changed).toBe(true)
    expect(JSON.parse(result.body)).toEqual({ model: 'gpt-6.1-sol', messages: [] })
  })

  it('rewrites max_tokens to max_completion_tokens for Sol', () => {
    const result = stripUnsupportedOpenAISamplingBody(
      JSON.stringify({ model: 'gpt-6.1-sol', max_tokens: 800 })
    )
    expect(JSON.parse(result.body)).toEqual({
      model: 'gpt-6.1-sol',
      max_completion_tokens: 800,
    })
  })

  it('leaves temperature alone for non-Sol models', () => {
    const raw = JSON.stringify({ model: 'gpt-4.1-mini', temperature: 0.7 })
    expect(stripUnsupportedOpenAISamplingBody(raw)).toEqual({ body: raw, changed: false })
  })

  it('detects Sol in the model id', () => {
    expect(openaiModelAllowsCustomSampling('gpt-6.1-sol')).toBe(false)
    expect(openaiModelAllowsCustomSampling('gpt-4.1')).toBe(true)
  })
})
