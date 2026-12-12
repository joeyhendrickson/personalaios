import 'server-only'

import { scheduleDebouncedUserContextRefresh } from '@/lib/ai-context/schedule-context-refresh'

/** Debounced advisor cache refresh — never run a full rebuild on every RS save. */
export function scheduleRevenueStreamerRagSync(
  userId: string,
  route = '/api/modules/revenue-streamer'
): void {
  scheduleDebouncedUserContextRefresh(userId, route)
}
