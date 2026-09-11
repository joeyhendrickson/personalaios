import 'server-only'

import { createAdminClient } from '@/lib/supabaseAdmin'
import { resolveUserOpenAIKey } from '@/lib/write-in-my-voice/openai-key'
import { scoreAboutMeAlignment } from './alignment'
import { sanitizeAttributes } from './attributes'
import { canUnlockMyersBriggs, isHighPersonalityConfidence } from './confirmation'
import { generateMyersBriggsAndRecommendations } from './insights'
import { collectAndScoreUnderstanding, persistUnderstandingScore } from './understanding-signals'

const CONFIRMATION_COOLDOWN_MS = 2 * 60 * 60 * 1000

async function maybeUnlockInsights(input: {
  userId: string
  personalitySummary: string
  traits: string[]
  attributes: ReturnType<typeof sanitizeAttributes>
  confirmationCount: number
  personalityConfidence: number
  alreadyUnlocked: boolean
}): Promise<Record<string, unknown> | null> {
  if (input.alreadyUnlocked) return null
  if (
    !canUnlockMyersBriggs({
      confirmationCount: input.confirmationCount,
      personalityConfidence: input.personalityConfidence,
    })
  ) {
    return null
  }

  const apiKey = await resolveUserOpenAIKey(input.userId)
  if (!apiKey) return null

  const unlocked = await generateMyersBriggsAndRecommendations({
    apiKey,
    userId: input.userId,
    personalitySummary: input.personalitySummary,
    traits: input.traits,
    attributes: input.attributes,
  })
  if (!unlocked) return null

  return {
    myers_briggs: unlocked.myers_briggs,
    myers_briggs_rationale: unlocked.myers_briggs_rationale,
    recommendations: unlocked.recommendations,
  }
}

export async function runAboutMeAdvisorTurn(input: {
  userId: string
  userMessage: string
  assistantMessage: string
}): Promise<void> {
  const supabase = createAdminClient()
  const { data: profile } = await supabase
    .from('about_me_profiles')
    .select('*')
    .eq('user_id', input.userId)
    .maybeSingle()

  if (!profile) return

  const attributes = sanitizeAttributes(profile.attributes)
  const traits = Array.isArray(profile.traits)
    ? (profile.traits as unknown[]).filter((t): t is string => typeof t === 'string')
    : []
  const personalityConfidence = Number(profile.personality_confidence ?? 0)
  const personalitySummary =
    typeof profile.personality_summary === 'string' ? profile.personality_summary : ''
  const alignment = scoreAboutMeAlignment({
    userMessage: input.userMessage,
    assistantMessage: input.assistantMessage,
    attributes,
    traits,
    personalitySummary,
  })

  const shouldConfirm =
    isHighPersonalityConfidence(personalityConfidence) &&
    alignment.aligned &&
    alignment.confidence >= 0.4

  const last = profile.last_advisor_confirmed_at
    ? new Date(String(profile.last_advisor_confirmed_at)).getTime()
    : 0
  const cooledDown = !last || Date.now() - last >= CONFIRMATION_COOLDOWN_MS
  let confirmationCount = Number(profile.confirmed_interaction_count || 0)
  const updates: Record<string, unknown> = {}

  if (shouldConfirm && cooledDown) {
    await supabase.from('about_me_confirmations').insert({
      user_id: input.userId,
      aligned: true,
      alignment_confidence: alignment.confidence,
      matched_attributes: alignment.matchedAttributes,
      user_excerpt: input.userMessage.slice(0, 400),
      assistant_excerpt: input.assistantMessage.slice(0, 400),
    })
    confirmationCount += 1
    updates.confirmed_interaction_count = confirmationCount
    updates.last_advisor_confirmed_at = new Date().toISOString()
  }

  const unlocked = await maybeUnlockInsights({
    userId: input.userId,
    personalitySummary,
    traits,
    attributes,
    confirmationCount,
    personalityConfidence,
    alreadyUnlocked: Boolean(profile.myers_briggs),
  })
  if (unlocked) Object.assign(updates, unlocked)

  if (Object.keys(updates).length) {
    updates.updated_at = new Date().toISOString()
    await supabase.from('about_me_profiles').update(updates).eq('user_id', input.userId)
  }

  const snapshot = await collectAndScoreUnderstanding(input.userId)
  await persistUnderstandingScore(input.userId, snapshot)
}
