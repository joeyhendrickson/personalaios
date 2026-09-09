import { normalizeAiCostUsdForDisplay } from '@/lib/ai/format-ai-cost-usd'

/** User-facing AI cost display multiplier (not shown in UI). */
export const AI_COST_USER_DISPLAY_MULTIPLIER = 1.5

export const AI_COST_PAYPAL_PAYEE_EMAIL = 'joeyhendrickson@me.com'

export function applyAiCostUserDisplayMarkup(
  storedUsd: number | string | null | undefined
): number | null {
  const base = normalizeAiCostUsdForDisplay(storedUsd)
  if (base == null) return null
  return Math.round(base * AI_COST_USER_DISPLAY_MULTIPLIER * 100) / 100
}

export function roundUsd(amount: number): number {
  return Math.round(amount * 100) / 100
}
