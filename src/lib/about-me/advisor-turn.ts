import 'server-only'

import { createAdminClient } from '@/lib/supabaseAdmin'
import { resolveUserOpenAIKey } from '@/lib/write-in-my-voice/openai-key'
import { scoreAboutMeAlignment } from './alignment'
import { sanitizeAttributes } from './attributes'
import { generateMyersBriggsAndRecommendations } from './insights'
import { CONFIRMATIONS_FOR_MYERS_BRIGGS } from './understanding'
import { collectAndScoreUnderstanding, persistUnderstandingScore } from './understanding-signals'

const CONFIRMATION_COOLDOWN_MS = 6 * 60 * 60 * 1000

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

  const attributes = sanitizeAttributes(profile?.attributes)
  const traits = Array.isArray(profile?.traits)
    ? (profile?.traits as unknown[]).filter((t): t is string => typeof t === 'string')
    : []
  const personalityConfidence = Number(profile?.personality_confidence ?? 0)
  const alignment = scoreAboutMeAlignment({
    userMessage: input.userMessage,
    assistantMessage: input.assistantMessage,
    attributes,
    traits,
    personalitySummary:
      typeof profile?.personality_summary === 'string' ? profile.personality_summary : '',
  })

  const shouldConfirm =
    Boolean(profile) &&
    personalityConfidence >= 0.9 &&
    alignment.aligned &&
    alignment.confidence >= 0.4

  if (shouldConfirm && profile) {
    const last = profile.last_advisor_confirmed_at
      ? new Date(String(profile.last_advisor_confirmed_at)).getTime()
      : 0
    const cooledDown = !last || Date.now() - last >= CONFIRMATION_COOLDOWN_MS
    if (cooledDown) {
      await supabase.from('about_me_confirmations').insert({
        user_id: input.userId,
        aligned: true,
        alignment_confidence: alignment.confidence,
        matched_attributes: alignment.matchedAttributes,
        user_excerpt: input.userMessage.slice(0, 400),
        assistant_excerpt: input.assistantMessage.slice(0, 400),
      })
      const nextCount = Number(profile.confirmed_interaction_count || 0) + 1
      const updates: Record<string, unknown> = {
        confirmed_interaction_count: nextCount,
        last_advisor_confirmed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }

      if (nextCount >= CONFIRMATIONS_FOR_MYERS_BRIGGS && !profile.myers_briggs) {
        const apiKey = await resolveUserOpenAIKey(input.userId)
        if (apiKey) {
          const unlocked = await generateMyersBriggsAndRecommendations({
            apiKey,
            userId: input.userId,
            personalitySummary: String(profile.personality_summary || ''),
            traits,
            attributes,
          })
          if (unlocked) {
            updates.myers_briggs = unlocked.myers_briggs
            updates.myers_briggs_rationale = unlocked.myers_briggs_rationale
            updates.recommendations = unlocked.recommendations
          }
        }
      }

      await supabase.from('about_me_profiles').update(updates).eq('user_id', input.userId)
    }
  }

  const snapshot = await collectAndScoreUnderstanding(input.userId)
  if (profile) {
    await persistUnderstandingScore(input.userId, snapshot)
  }
}
