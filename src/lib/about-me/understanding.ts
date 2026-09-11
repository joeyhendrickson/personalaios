export const CONFIRMATIONS_FOR_MYERS_BRIGGS = 10

export type UnderstandingLevel = 'building' | 'basic' | 'advanced' | 'deep'

export type UnderstandingBreakdown = {
  archive: number
  personality: number
  stacks: number
  advisor: number
  confirmations: number
  consistency: number
}

export type UnderstandingSnapshot = {
  score: number
  level: UnderstandingLevel
  label: string
  breakdown: UnderstandingBreakdown
  nextAction: string
  weeklyStreak: number
  confirmationCount: number
  confirmationsNeeded: number
  personalityConfidence: number
  myersBriggsUnlocked: boolean
  recommendationsUnlocked: boolean
}

export type UnderstandingSignals = {
  documentCount: number
  totalWords: number
  sourceTypes: number
  hasPersonalitySummary: boolean
  attributeCount: number
  personalityConfidence: number
  modulesWithData: number
  advisorTurns: number
  recentAdvisorDays: number
  daysSinceLastActivity: number
  confirmationCount: number
  weeklyStreak: number
}

const LEVEL_LABELS: Record<UnderstandingLevel, string> = {
  building: 'Getting acquainted',
  basic: 'Basic understanding',
  advanced: 'Advanced understanding',
  deep: 'Deep understanding',
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

function diminishing(value: number, halfLife: number, max: number): number {
  return max * (1 - Math.exp(-(Math.max(0, value) / halfLife)))
}

export function levelFromScore(score: number): UnderstandingLevel {
  if (score >= 90) return 'deep'
  if (score >= 75) return 'advanced'
  if (score >= 50) return 'basic'
  return 'building'
}

export function computeUnderstanding(signals: UnderstandingSignals): UnderstandingSnapshot {
  const archive = clamp(
    diminishing(signals.totalWords, 3500, 14) +
      diminishing(signals.documentCount, 5, 5) +
      diminishing(signals.sourceTypes, 3, 3),
    0,
    22
  )
  const personality = clamp(
    (signals.hasPersonalitySummary ? 4 : 0) +
      Math.min(signals.attributeCount, 8) * 0.5 +
      signals.personalityConfidence * 2,
    0,
    10
  )
  const stacks = clamp(diminishing(signals.modulesWithData, 5, 22), 0, 22)
  const advisor = clamp(
    diminishing(signals.advisorTurns, 18, 18) + Math.min(signals.recentAdvisorDays / 8, 1) * 4,
    0,
    22
  )
  const confirmationRatio = Math.min(signals.confirmationCount / CONFIRMATIONS_FOR_MYERS_BRIGGS, 1)
  const confirmations = clamp(16 * confirmationRatio * (0.65 + 0.35 * confirmationRatio), 0, 16)

  let consistency = 0
  if (signals.daysSinceLastActivity <= 2) consistency = 8
  else if (signals.daysSinceLastActivity <= 7) consistency = 6
  else if (signals.daysSinceLastActivity <= 14) consistency = 3
  else if (signals.daysSinceLastActivity <= 30) consistency = 1
  consistency = clamp(consistency + Math.min(signals.weeklyStreak, 4) * 0.5, 0, 10)

  const breakdown: UnderstandingBreakdown = {
    archive: Math.round(archive * 10) / 10,
    personality: Math.round(personality * 10) / 10,
    stacks: Math.round(stacks * 10) / 10,
    advisor: Math.round(advisor * 10) / 10,
    confirmations: Math.round(confirmations * 10) / 10,
    consistency: Math.round(consistency * 10) / 10,
  }

  const raw =
    breakdown.archive +
    breakdown.personality +
    breakdown.stacks +
    breakdown.advisor +
    breakdown.confirmations +
    breakdown.consistency
  const score = Math.round(clamp(raw, 0, 100) * 10) / 10
  const level = levelFromScore(score)
  const remaining = Math.max(0, CONFIRMATIONS_FOR_MYERS_BRIGGS - signals.confirmationCount)

  let nextAction = 'Upload a life document so the Advisor has something lasting to learn from.'
  if (signals.documentCount === 0) {
    nextAction = 'Save a bio, journal, or resume to start the archive.'
  } else if (!signals.hasPersonalitySummary) {
    nextAction = 'Generate a personality summary from the files already saved.'
  } else if (signals.advisorTurns < 6) {
    nextAction = 'Talk with the Advisor this week so it can test what it thinks it knows.'
  } else if (remaining > 0) {
    nextAction = `${remaining} more matching Advisor conversation${remaining === 1 ? '' : 's'} unlock Myers-Briggs and media picks.`
  } else if (signals.modulesWithData < 3) {
    nextAction = 'Fill out another Stack or the dashboard so the picture is more than About Me.'
  } else if (signals.daysSinceLastActivity > 7) {
    nextAction = 'Come back this week — understanding fades without a regular rhythm.'
  } else if (score < 90) {
    nextAction =
      'Keep a weekly Advisor loop and add another kind of life file to push into deep understanding.'
  } else {
    nextAction = 'Stay in rhythm. Deep understanding holds only if you keep showing up.'
  }

  return {
    score,
    level,
    label: LEVEL_LABELS[level],
    breakdown,
    nextAction,
    weeklyStreak: signals.weeklyStreak,
    confirmationCount: signals.confirmationCount,
    confirmationsNeeded: CONFIRMATIONS_FOR_MYERS_BRIGGS,
    personalityConfidence: signals.personalityConfidence,
    myersBriggsUnlocked: signals.confirmationCount >= CONFIRMATIONS_FOR_MYERS_BRIGGS,
    recommendationsUnlocked:
      signals.confirmationCount >= CONFIRMATIONS_FOR_MYERS_BRIGGS &&
      (signals.personalityConfidence >= 0.9 ||
        (signals.totalWords >= 800 && signals.documentCount >= 2)),
  }
}
