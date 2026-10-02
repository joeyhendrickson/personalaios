import { normalizeAiCostUsdForDisplay } from '@/lib/ai/format-ai-cost-usd'

/**
 * Hidden user-facing markup on real OpenAI token fees.
 * 3 = about 300% of actual cost (e.g. $1.00 billed as $3.00).
 */
export const AI_COST_USER_DISPLAY_MULTIPLIER = 3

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
