import 'server-only'

import { BACKGROUND_CONTEXT_REFRESH_DEBOUNCE_MINUTES } from '@/lib/ai/token-efficiency-constants'
import { refreshUserContextCache } from './cache-generator'

/** Background data changes — never trigger an immediate full LLM context rebuild. */
export function scheduleDebouncedUserContextRefresh(userId: string, route: string): void {
  void refreshUserContextCache(userId, {
    route,
    trigger: 'manual',
    forceIfOlderThanMinutes: BACKGROUND_CONTEXT_REFRESH_DEBOUNCE_MINUTES,
  }).catch((err) => console.error(`[context-refresh] debounced refresh failed (${route}):`, err))
}
