import { LIFESTACKS_NORTH_STAR } from '@/lib/product/north-star'

export const HIGH_PERSONALITY_CONFIDENCE = 0.9
export const CONFIRMATIONS_FOR_UNLOCK = 10

export function isHighPersonalityConfidence(value: number | null | undefined): boolean {
  return Number(value ?? 0) >= HIGH_PERSONALITY_CONFIDENCE
}

export function canUnlockMyersBriggs(input: {
  confirmationCount: number
  personalityConfidence: number
}): boolean {
  return (
    input.confirmationCount >= CONFIRMATIONS_FOR_UNLOCK &&
    isHighPersonalityConfidence(input.personalityConfidence)
  )
}

export function canUnlockRecommendations(input: {
  confirmationCount: number
  personalityConfidence: number
}): boolean {
  return canUnlockMyersBriggs(input)
}

export function formatAboutMeConfirmationGuidance(input: {
  personalityConfidence: number
  confirmationCount: number
  attributes: string[]
  myersBriggs?: string | null
}): string | null {
  if (!isHighPersonalityConfidence(input.personalityConfidence)) return null
  const remaining = Math.max(0, CONFIRMATIONS_FOR_UNLOCK - input.confirmationCount)
  const attrLine = input.attributes.length
    ? `Stored attributes to test: ${input.attributes.slice(0, 8).join(', ')}.`
    : 'Use the stored personality summary if no attributes are named.'
  const unlockLine = input.myersBriggs
    ? `Myers-Briggs assumption already unlocked: ${input.myersBriggs}. Do not invent a different type.`
    : remaining === 0
      ? 'Ten matching conversations are recorded. Do not announce Myers-Briggs unless MODULE CONTEXT already shows it unlocked.'
      : `${remaining} more matching conversation${remaining === 1 ? '' : 's'} until a Myers-Briggs assumption may be estimated offline — never invent one in chat.`

  return `ABOUT ME CONFIRMATION (apply every Advisor turn while confidence is 90%+):
${LIFESTACKS_NORTH_STAR}
Personality confidence is ${Math.round(input.personalityConfidence * 100)}%. ${attrLine}
Quietly check one stored attribute or assumption against what they are saying now. If it fits, reflect it in your own words and tie it to a goal or wellness next step. Do not run a personality quiz.
${unlockLine}`
}
