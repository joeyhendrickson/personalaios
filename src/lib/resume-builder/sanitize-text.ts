/** PostgREST sends rows as JSON; Postgres rejects strings with invalid \\u escapes (common in PDF text). */

export function sanitizeResumeStorageText(text: string): string {
  if (!text) return ''

  let sanitized = text.replace(/\0/g, '')

  // Drop unpaired UTF-16 surrogates (invalid UTF-8 for Postgres text).
  sanitized = sanitized.replace(/[\uD800-\uDFFF]/g, '')

  // Break invalid JSON-style \\u sequences (e.g. "\\undergraduate", "\\url") before storage.
  sanitized = sanitized.replace(/\\u(?![0-9a-fA-F]{4})/g, 'u')

  // Lone trailing backslashes can confuse downstream JSON encoding.
  sanitized = sanitized.replace(/\\+$/g, '')

  return sanitized.trim()
}

export function sanitizeJsonForStorage<T>(value: T): T {
  if (typeof value === 'string') {
    return sanitizeResumeStorageText(value) as T
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeJsonForStorage(item)) as T
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, nested]) => [
        key,
        sanitizeJsonForStorage(nested),
      ])
    ) as T
  }
  return value
}
