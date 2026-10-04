/** GPT-6.1 Sol only accepts the default temperature (1). Other sampling fields fail the same way. */
export function openaiModelAllowsCustomSampling(modelId: string): boolean {
  return !/sol/i.test(modelId)
}

export function isSolChatModel(modelId: string): boolean {
  return /sol/i.test(modelId)
}

function bodyToString(body: unknown): string | null {
  if (typeof body === 'string') return body
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(body)) return body.toString('utf8')
  if (body instanceof Uint8Array) return new TextDecoder().decode(body)
  return null
}

export function stripUnsupportedOpenAISamplingBody(
  body: string,
  modelId?: string
): { body: string; changed: boolean } {
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object') return { body, changed: false }

    const id = modelId || (typeof parsed.model === 'string' ? parsed.model : '')
    if (!id || !isSolChatModel(id)) return { body, changed: false }

    let changed = false
    if (parsed.temperature != null && parsed.temperature !== 1) {
      delete parsed.temperature
      changed = true
    }
    if (parsed.top_p != null && parsed.top_p !== 1) {
      delete parsed.top_p
      changed = true
    }
    if (parsed.max_tokens != null && parsed.max_completion_tokens == null) {
      parsed.max_completion_tokens = parsed.max_tokens
      delete parsed.max_tokens
      changed = true
    }
    return { body: changed ? JSON.stringify(parsed) : body, changed }
  } catch {
    return { body, changed: false }
  }
}

export function openaiFetchWithoutUnsupportedSampling(
  originalFetch: typeof fetch = fetch
): typeof fetch {
  return (input, init) => {
    const raw = bodyToString(init?.body)
    if (!raw) return originalFetch(input, init)
    const next = stripUnsupportedOpenAISamplingBody(raw)
    return originalFetch(input, next.changed ? { ...init, body: next.body } : init)
  }
}
