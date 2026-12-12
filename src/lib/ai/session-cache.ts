import { createHash } from 'crypto'

export function hashSessionInput(
  parts: Array<string | number | boolean | null | undefined>
): string {
  const normalized = parts
    .map((p) =>
      String(p ?? '')
        .trim()
        .replace(/\s+/g, ' ')
    )
    .join('\u001f')
  return createHash('sha256').update(normalized).digest('hex').slice(0, 24)
}

export type SessionCacheEnvelope<T> = {
  v: number
  inputHash: string
  cachedAt: string
  data: T
}

function isEnvelope<T>(raw: unknown, version: number): raw is SessionCacheEnvelope<T> {
  if (!raw || typeof raw !== 'object') return false
  const o = raw as Record<string, unknown>
  return o.v === version && typeof o.inputHash === 'string' && 'data' in o
}

export function readSessionCache<T>(
  bucket: Record<string, unknown> | null | undefined,
  key: string,
  inputHash: string,
  version: number
): T | null {
  if (!bucket || typeof bucket !== 'object') return null
  const raw = bucket[key]
  if (!isEnvelope<T>(raw, version)) return null
  if (raw.inputHash !== inputHash) return null
  return raw.data
}

export function writeSessionCache<T>(
  bucket: Record<string, unknown> | null | undefined,
  key: string,
  inputHash: string,
  version: number,
  data: T
): Record<string, unknown> {
  const base = bucket && typeof bucket === 'object' ? { ...bucket } : {}
  const entry: SessionCacheEnvelope<T> = {
    v: version,
    inputHash,
    cachedAt: new Date().toISOString(),
    data,
  }
  return { ...base, [key]: entry }
}

export function mergeContextSnapshot(
  existing: Record<string, unknown> | null | undefined,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const base = existing && typeof existing === 'object' ? { ...existing } : {}
  return { ...base, ...patch }
}
