/**
 * Data governance for Advisor RAG / Pinecone.
 *
 * Isolation layers (all required):
 * 1. Namespace = the user's UUID (vectors for other users are not even queried)
 * 2. Metadata filter user_id = that same UUID on every query
 * 3. Post-query drop of any match whose metadata.user_id or vector id is not that user
 * 4. Postgres About Me / voice documents are RLS-scoped and written only with auth.uid()
 *
 * Never query Pinecone with a client-supplied user id. Callers must pass the
 * authenticated session user id.
 */

const USER_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isAdvisorUserId(userId: string | null | undefined): userId is string {
  return typeof userId === 'string' && USER_ID_RE.test(userId.trim())
}

export function requireAdvisorUserId(userId: string): string {
  const id = typeof userId === 'string' ? userId.trim() : ''
  if (!isAdvisorUserId(id)) {
    throw new Error('Advisor RAG refused: invalid user scope')
  }
  return id
}

export function pineconeIdPrefixForUser(userId: string): string {
  return `${requireAdvisorUserId(userId).slice(0, 8)}_`
}

/** True only when metadata and vector id both belong to the requested user. */
export function pineconeMatchBelongsToUser(input: {
  requestedUserId: string
  metadataUserId: unknown
  vectorId?: string | null
}): boolean {
  if (!isAdvisorUserId(input.requestedUserId)) return false
  if (input.metadataUserId !== input.requestedUserId) return false
  if (input.vectorId) {
    if (!input.vectorId.startsWith(pineconeIdPrefixForUser(input.requestedUserId))) return false
  }
  return true
}
