import { hashContent } from '@/lib/relationship-manager/mbox/mbox-embeddings'
import type { AdvisorVectorChunk } from '@/lib/advisor-vector/types'
import { splitTextIntoChunks } from '@/lib/write-in-my-voice/voice-chunks'
import { ABOUT_ME_CHUNK_SIZE, ABOUT_ME_MODULE_ID, aboutMeDocumentChunkId } from './constants'

export function buildAboutMeCorpusChunks(input: {
  documents: Array<{
    id: string
    source_type: string
    content_text: string
    file_name: string
    title?: string | null
  }>
}): AdvisorVectorChunk[] {
  const out: AdvisorVectorChunk[] = []
  const seen = new Set<string>()

  for (const doc of input.documents) {
    const parts = splitTextIntoChunks(doc.content_text, ABOUT_ME_CHUNK_SIZE)
    const label = doc.title?.trim() || doc.file_name
    parts.forEach((text, i) => {
      const chunkId = aboutMeDocumentChunkId(doc.id, i)
      if (seen.has(chunkId)) return
      seen.add(chunkId)
      out.push({
        chunkId,
        text: `[About Me · ${doc.source_type}] ${text}`,
        contentHash: hashContent(text),
        moduleId: ABOUT_ME_MODULE_ID,
        sourceType: 'module_note',
        label: `About Me: ${label} (${i + 1}/${parts.length})`,
      })
    })
  }

  return out
}
