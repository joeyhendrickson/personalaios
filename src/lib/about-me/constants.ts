/** Canonical module identifier — matches route, Pinecone metadata, and chunk prefixes */
export const ABOUT_ME_MODULE_ID = 'about-me'

export const ABOUT_ME_CORPUS_PREFIX = `${ABOUT_ME_MODULE_ID}:corpus`

export const ABOUT_ME_SOURCE_TYPES = [
  'facebook',
  'blog',
  'writing',
  'resume',
  'website',
  'document',
  'other',
] as const

export type AboutMeSourceType = (typeof ABOUT_ME_SOURCE_TYPES)[number]

export const ABOUT_ME_SOURCE_LABELS: Record<AboutMeSourceType, string> = {
  facebook: 'Facebook / social posts',
  blog: 'Blog or website writing',
  writing: 'Personal writing',
  resume: 'Resume or bio',
  website: 'Personal website',
  document: 'Document',
  other: 'Other',
}

export const MAX_ABOUT_ME_UPLOAD_BYTES = 5 * 1024 * 1024
export const MAX_ABOUT_ME_DOCUMENTS = 50
export const MIN_ABOUT_ME_WORDS = 20
export const ABOUT_ME_CHUNK_SIZE = 1200

export function aboutMeDocumentChunkId(documentId: string, chunkIndex: number): string {
  return `${ABOUT_ME_CORPUS_PREFIX}:doc:${documentId}:chunk:${chunkIndex}`
}

export const ABOUT_ME_PROFILE_CHUNK_ID = `${ABOUT_ME_MODULE_ID}:profile:personality`

export function isAboutMeProfileChunkId(chunkId: string): boolean {
  return (
    chunkId === ABOUT_ME_PROFILE_CHUNK_ID || chunkId.startsWith(`${ABOUT_ME_MODULE_ID}:profile:`)
  )
}
