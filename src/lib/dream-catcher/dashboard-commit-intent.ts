import type { OnboardingPlan } from '@/lib/dream-catcher/generate-onboarding-plan'
import { normalizeOnboardingPlan } from '@/lib/dream-catcher/normalize-onboarding-plan'

export function dashboardCommitIntent({
  confirmed,
  plan,
  source,
  assessmentSource,
}: {
  confirmed: unknown
  plan: unknown
  source: unknown
  assessmentSource: unknown
}):
  | { kind: 'reviewed'; plan: OnboardingPlan }
  | { kind: 'legacy_fear_catcher' }
  | { kind: 'reject' } {
  // Fear Catcher has its own existing explicit add button and has no prebuilt plan.
  if (
    source === 'fear_catcher' &&
    assessmentSource === 'fear_catcher' &&
    plan === undefined &&
    confirmed === undefined
  ) {
    return { kind: 'legacy_fear_catcher' }
  }

  if (confirmed !== true) return { kind: 'reject' }
  const reviewed = normalizeOnboardingPlan(plan)
  return reviewed?.items.some((item) => item.type === 'create_goal')
    ? { kind: 'reviewed', plan: reviewed }
    : { kind: 'reject' }
}
