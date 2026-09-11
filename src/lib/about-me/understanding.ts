import {
  canUnlockMyersBriggs,
  canUnlockRecommendations,
  CONFIRMATIONS_FOR_UNLOCK,
} from './confirmation'

export const CONFIRMATIONS_FOR_MYERS_BRIGGS = CONFIRMATIONS_FOR_UNLOCK

export type UnderstandingLevel = 'building' | 'basic' | 'advanced' | 'deep'

export type UnderstandingBreakdown = {
  archive: number
  personality: number
  stacks: number
  dashboard: number
  advisor: number
  confirmations: number
  consistency: number
}

export type UnderstandingQuest = {
  id: string
  title: string
  reason: string
  href: string
  surface: 'about-me' | 'dashboard' | 'stacks' | 'advisor'
}

export type UnderstandingSnapshot = {
  score: number
  level: UnderstandingLevel
  label: string
  breakdown: UnderstandingBreakdown
  nextAction: string
  quests: UnderstandingQuest[]
  weeklyStreak: number
  confirmationCount: number
  confirmationsNeeded: number
  personalityConfidence: number
  daysSinceLastActivity: number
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
  dashboardActivity: number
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

function ratio(value: number, k: number): number {
  const v = Math.max(0, value)
  return v / (v + k)
}

export function levelFromScore(score: number): UnderstandingLevel {
  if (score >= 90) return 'deep'
  if (score >= 75) return 'advanced'
  if (score >= 50) return 'basic'
  return 'building'
}

function applyMaintenanceCap(score: number, daysSince: number): number {
  if (daysSince > 30) return Math.min(score, 49)
  if (daysSince > 14) return Math.min(score, 74)
  if (daysSince > 7) return Math.min(score, 89)
  return score
}

export function buildUnderstandingQuests(
  signals: UnderstandingSignals,
  score: number
): UnderstandingQuest[] {
  const remaining = Math.max(0, CONFIRMATIONS_FOR_MYERS_BRIGGS - signals.confirmationCount)
  const candidates: UnderstandingQuest[] = []

  if (signals.documentCount === 0) {
    candidates.push({
      id: 'upload',
      title: 'Save a life file',
      reason: 'A life file gives the Advisor something real to move your goals and wellness.',
      href: '/modules/about-me',
      surface: 'about-me',
    })
  } else if (!signals.hasPersonalitySummary) {
    candidates.push({
      id: 'summary',
      title: 'Generate your personality summary',
      reason: 'Turn the files you already saved into a model that can move your goals.',
      href: '/modules/about-me',
      surface: 'about-me',
    })
  } else if (signals.documentCount < 3) {
    candidates.push({
      id: 'another-file',
      title: 'Add another kind of file',
      reason: 'A second source makes the reading harder to fake and easier to trust.',
      href: '/modules/about-me',
      surface: 'about-me',
    })
  }

  if (signals.dashboardActivity < 3) {
    candidates.push({
      id: 'dashboard',
      title: 'Move a goal, task, or habit',
      reason:
        'Dashboard activity is how understanding becomes a better week of goals and wellness.',
      href: '/dashboard#workspace',
      surface: 'dashboard',
    })
  }

  if (signals.modulesWithData < 3) {
    candidates.push({
      id: 'stacks',
      title: 'Fill out another Stack',
      reason:
        'Fitness, gratitude, budget, or relationships thicken the picture so advice can improve real life.',
      href: '/modules',
      surface: 'stacks',
    })
  }

  if (signals.advisorTurns < 8 || remaining > 0) {
    candidates.push({
      id: 'advisor',
      title:
        remaining > 0 ? 'Talk with the Advisor about a real goal' : 'Check in with the Advisor',
      reason:
        remaining > 0
          ? `${remaining} matching conversation${remaining === 1 ? '' : 's'} left — talk about a real goal, not a personality quiz.`
          : 'A short coaching loop keeps advice honest and aimed at this week.',
      href: '/dashboard',
      surface: 'advisor',
    })
  }

  if (signals.daysSinceLastActivity > 3) {
    candidates.push({
      id: 'rhythm',
      title: 'Come back this week',
      reason:
        signals.daysSinceLastActivity > 7
          ? 'Understanding drops a tier if you go quiet for too long.'
          : 'A weekly streak is what holds basic, advanced, and deep.',
      href: '/dashboard',
      surface: 'dashboard',
    })
  }

  if (score >= 85 && score < 90) {
    candidates.unshift({
      id: 'near-deep',
      title: 'One more honest week',
      reason:
        'You are close to deep understanding — streak and a matching Advisor chat will do it.',
      href: '/dashboard',
      surface: 'advisor',
    })
  }

  const seen = new Set<string>()
  const unique = candidates.filter((q) => {
    if (seen.has(q.id)) return false
    seen.add(q.id)
    return true
  })

  if (!unique.length) {
    unique.push({
      id: 'maintain',
      title: 'Keep the weekly loop',
      reason:
        'Deep understanding stays only if you keep moving goals and wellness through the dashboard, stacks, and Advisor.',
      href: '/dashboard#workspace',
      surface: 'dashboard',
    })
  }

  return unique.slice(0, 3)
}

export function computeUnderstanding(signals: UnderstandingSignals): UnderstandingSnapshot {
  const archive = clamp(
    18 *
      (0.5 * ratio(signals.totalWords, 2000) +
        0.3 * ratio(signals.documentCount, 3) +
        0.2 * ratio(signals.sourceTypes, 2)),
    0,
    18
  )
  const personality = clamp(
    8 *
      ((signals.hasPersonalitySummary ? 0.4 : 0) +
        0.35 * Math.min(signals.attributeCount / 6, 1) +
        0.25 * Math.min(signals.personalityConfidence, 1)),
    0,
    8
  )
  const stacks = clamp(16 * ratio(signals.modulesWithData, 3), 0, 16)
  const dashboard = clamp(12 * ratio(signals.dashboardActivity, 4), 0, 12)
  const advisor = clamp(
    16 * (0.7 * ratio(signals.advisorTurns, 10) + 0.3 * ratio(signals.recentAdvisorDays, 5)),
    0,
    16
  )
  const confirmationRatio = Math.min(signals.confirmationCount / CONFIRMATIONS_FOR_MYERS_BRIGGS, 1)
  const confirmations = clamp(16 * confirmationRatio ** 1.4, 0, 16)

  let consistency = 0
  if (signals.daysSinceLastActivity <= 2) consistency = 10
  else if (signals.daysSinceLastActivity <= 7) consistency = 7
  else if (signals.daysSinceLastActivity <= 14) consistency = 3
  consistency = clamp(consistency + Math.min(signals.weeklyStreak, 4), 0, 14)

  const lifeLoop =
    signals.documentCount >= 1 &&
    signals.daysSinceLastActivity <= 7 &&
    (signals.advisorTurns >= 1 || signals.modulesWithData >= 1 || signals.dashboardActivity >= 1)
      ? 8
      : 0

  const breakdown: UnderstandingBreakdown = {
    archive: Math.round(archive * 10) / 10,
    personality: Math.round(personality * 10) / 10,
    stacks: Math.round(stacks * 10) / 10,
    dashboard: Math.round(dashboard * 10) / 10,
    advisor: Math.round(advisor * 10) / 10,
    confirmations: Math.round(confirmations * 10) / 10,
    consistency: Math.round(consistency * 10) / 10,
  }

  const raw = clamp(
    breakdown.archive +
      breakdown.personality +
      breakdown.stacks +
      breakdown.dashboard +
      breakdown.advisor +
      breakdown.confirmations +
      breakdown.consistency +
      lifeLoop,
    0,
    100
  )
  const score = Math.round(applyMaintenanceCap(raw, signals.daysSinceLastActivity) * 10) / 10
  const level = levelFromScore(score)
  const quests = buildUnderstandingQuests(signals, score)

  return {
    score,
    level,
    label: LEVEL_LABELS[level],
    breakdown,
    nextAction: quests[0]?.title || 'Keep showing up.',
    quests,
    weeklyStreak: signals.weeklyStreak,
    confirmationCount: signals.confirmationCount,
    confirmationsNeeded: CONFIRMATIONS_FOR_MYERS_BRIGGS,
    personalityConfidence: signals.personalityConfidence,
    daysSinceLastActivity: signals.daysSinceLastActivity,
    myersBriggsUnlocked: canUnlockMyersBriggs({
      confirmationCount: signals.confirmationCount,
      personalityConfidence: signals.personalityConfidence,
    }),
    recommendationsUnlocked: canUnlockRecommendations({
      confirmationCount: signals.confirmationCount,
      personalityConfidence: signals.personalityConfidence,
    }),
  }
}
