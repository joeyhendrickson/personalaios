import { z } from 'zod'

/** Optional calendar date `YYYY-MM-DD`, or null to clear. */
export const optionalIsoDateSchema = z.preprocess(
  (value) => (value === '' || value === undefined ? null : value),
  z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.null()]).optional()
)

export function toDateInputValue(iso?: string | null): string {
  if (!iso || typeof iso !== 'string') return ''
  return iso.slice(0, 10)
}
