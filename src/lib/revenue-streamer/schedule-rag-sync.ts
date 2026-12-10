import 'server-only'

import { refreshUserContextCache } from '@/lib/ai-context/cache-generator'

/** Refresh advisor cache + Pinecone vectors after the user saves Revenue Streamer work. */
export function scheduleRevenueStreamerRagSync(
  userId: string,
  route = '/api/modules/revenue-streamer'
): void {
  void refreshUserContextCache(userId, { route, trigger: 'manual' }).catch((err) =>
    console.error('[revenue-streamer] advisor RAG refresh failed', err)
  )
}
