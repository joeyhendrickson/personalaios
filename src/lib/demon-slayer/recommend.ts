import type { DsContextSnapshot, DsPhaseData, DsRecommendation } from './types'

function installed(ctx: DsContextSnapshot, id: string): boolean {
  return ctx.installed_modules.includes(id)
}

export function buildDemonSlayerRecommendations(
  ctx: DsContextSnapshot,
  phase: DsPhaseData
): DsRecommendation[] {
  const recs: DsRecommendation[] = []

  const wantsRumination =
    phase.gap_behaviors.includes('rumination') ||
    (ctx.avg_rumination != null && ctx.avg_rumination >= 6)
  if (wantsRumination && installed(ctx, 'narrative-integration')) {
    recs.push({
      module_id: 'narrative-integration',
      title: 'I Am Present — Rumination path',
      reason:
        'Looping thoughts are showing up. I Am Present can move you from replay to grounding and one next action — without digging for graphic detail.',
      href: '/modules/narrative-integration',
      priority: 90,
    })
  }

  if (
    (phase.gap_behaviors.includes('substances') ||
      (ctx.last_sober_check_in_days != null && ctx.last_sober_check_in_days > 7)) &&
    installed(ctx, 'sobriety-tracker')
  ) {
    recs.push({
      module_id: 'sobriety-tracker',
      title: 'Sobriety Tracker',
      reason: 'Honest check-in links drinking decisions to fitness, budget, and rumination flags.',
      href: '/modules/sobriety-tracker',
      priority: 85,
    })
  }

  if (phase.gap_behaviors.includes('screens') && installed(ctx, 'focus-enhancer')) {
    recs.push({
      module_id: 'focus-enhancer',
      title: 'Focus Enhancer',
      reason:
        'Screen time often fills the gap when vision goes quiet. Compare usage to your stated goals.',
      href: '/modules/focus-enhancer',
      priority: 70,
    })
  }

  const fearSeed = phase.protected_fear.trim() || phase.seed_fear_for_fta.trim()
  if (fearSeed && installed(ctx, 'fears-to-action')) {
    recs.push({
      module_id: 'fears-to-action',
      title: 'Fears to Action Method',
      reason: `Turn "${fearSeed.slice(0, 80)}${fearSeed.length > 80 ? '…' : ''}" into ranked, controllable actions on your board.`,
      href: '/modules/fears-to-action',
      priority: 80,
    })
  }

  if (!ctx.vision?.trim() && installed(ctx, 'dream-catcher')) {
    recs.push({
      module_id: 'dream-catcher',
      title: 'Dream Catcher',
      reason:
        'Your vision statement is empty or stale. Catch what you are building toward before habits feel meaningless.',
      href: '/modules/dream-catcher',
      priority: 75,
    })
  } else if (ctx.vision && installed(ctx, 'dream-catcher')) {
    recs.push({
      module_id: 'dream-catcher',
      title: 'Dream Catcher refresh',
      reason: 'Revisit or extend the vision you already wrote when the future feels blurry.',
      href: '/modules/dream-catcher',
      priority: 40,
    })
  }

  if (installed(ctx, 'gratitude-journal')) {
    recs.push({
      module_id: 'gratitude-journal',
      title: 'Gratitude Journal',
      reason: 'A short gratitude close rebuilds proof that good days happened — and can again.',
      href: '/modules/gratitude-journal',
      priority: 35,
    })
  }

  return recs.sort((a, b) => b.priority - a.priority)
}
