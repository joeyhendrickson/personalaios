import 'server-only'

import { createAdminClient } from '@/lib/supabaseAdmin'
import { embedTexts } from '@/lib/ai/embeddings'
import { deleteAdvisorVectorsByIds, upsertAdvisorVectors } from '@/lib/advisor-vector/client'
import { isAdvisorRagEnabled, pineconeVectorId } from '@/lib/advisor-vector/config'
import { requireAdvisorUserId } from '@/lib/advisor-vector/user-scope'
import { buildAboutMeCorpusChunks } from './chunks'

type LedgerRow = {
  chunk_id: string
  content_hash: string
  pinecone_id: string
  document_id?: string | null
}

export async function syncAboutMeCorpusToPinecone(input: {
  userId: string
  documents: Array<{
    id: string
    source_type: string
    content_text: string
    file_name: string
    title?: string | null
  }>
}): Promise<{ upserted: number; deleted: number; skipped: boolean }> {
  const scopedUserId = requireAdvisorUserId(input.userId)

  if (!isAdvisorRagEnabled()) {
    return { upserted: 0, deleted: 0, skipped: true }
  }

  const supabase = createAdminClient()
  const chunks = buildAboutMeCorpusChunks({ documents: input.documents })

  const { data: ledgerRows } = await supabase
    .from('about_me_vector_ledger')
    .select('chunk_id, content_hash, pinecone_id, document_id')
    .eq('user_id', scopedUserId)

  const ledger = (ledgerRows ?? []) as LedgerRow[]
  const ledgerByChunk = new Map(ledger.map((r) => [r.chunk_id, r]))
  const nextChunkIds = new Set(chunks.map((c) => c.chunkId))

  const toUpsert = chunks.filter((c) => {
    const existing = ledgerByChunk.get(c.chunkId)
    return !existing || existing.content_hash !== c.contentHash
  })

  const toDelete = ledger.filter((r) => !nextChunkIds.has(r.chunk_id))

  if (toUpsert.length > 0) {
    const vectors = await embedTexts(toUpsert.map((c) => c.text))
    const items = toUpsert
      .map((chunk, i) => {
        const values = vectors[i]
        return values ? { chunk, values } : null
      })
      .filter((x): x is { chunk: (typeof toUpsert)[0]; values: number[] } => x !== null)

    if (items.length > 0) {
      await upsertAdvisorVectors(scopedUserId, items)

      for (const { chunk } of items) {
        const documentMatch = chunk.chunkId.match(/:doc:([^:]+):/)
        const documentId = documentMatch?.[1] ?? null
        await supabase.from('about_me_vector_ledger').upsert(
          {
            user_id: scopedUserId,
            chunk_id: chunk.chunkId,
            content_hash: chunk.contentHash,
            pinecone_id: pineconeVectorId(scopedUserId, chunk.chunkId),
            document_id: documentId,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,chunk_id' }
        )
      }
    }
  }

  if (toDelete.length > 0) {
    await deleteAdvisorVectorsByIds(
      scopedUserId,
      toDelete.map((r) => r.pinecone_id)
    )
    await supabase
      .from('about_me_vector_ledger')
      .delete()
      .eq('user_id', scopedUserId)
      .in(
        'chunk_id',
        toDelete.map((r) => r.chunk_id)
      )
  }

  return { upserted: toUpsert.length, deleted: toDelete.length, skipped: false }
}

export async function deleteAboutMeCorpusForDocument(
  userId: string,
  documentId: string
): Promise<void> {
  const scopedUserId = requireAdvisorUserId(userId)
  const supabase = createAdminClient()
  const { data: rows } = await supabase
    .from('about_me_vector_ledger')
    .select('chunk_id, pinecone_id')
    .eq('user_id', scopedUserId)
    .eq('document_id', documentId)

  if (!rows?.length) return

  if (isAdvisorRagEnabled()) {
    await deleteAdvisorVectorsByIds(
      scopedUserId,
      rows.map((r) => r.pinecone_id as string)
    )
  }

  await supabase
    .from('about_me_vector_ledger')
    .delete()
    .eq('user_id', scopedUserId)
    .eq('document_id', documentId)
}
