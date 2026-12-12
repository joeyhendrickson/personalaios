import type { RsLifeContext, RsStreamKind, RsStreamSource } from './types'

export type StreamScoreInput = {
  title: string
  description: string
  kind: RsStreamKind
  source: RsStreamSource
  estimated_monthly_revenue_usd: number
  estimated_months?: number
}

export type StreamScores = {
  difficulty: number
  probability: number
  value_score: number
  estimated_months: number
  rationale: string
}

function clampScore(n: number): number {
  return Math.min(10, Math.max(1, Math.round(n)))
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2)
  )
}

function skillOverlapRatio(title: string, description: string, skills: string[]): number {
  if (skills.length === 0) return 0
  const hay = tokenize(`${title} ${description}`)
  let hits = 0
  for (const skill of skills) {
    const parts = tokenize(skill)
    if ([...parts].some((p) => hay.has(p))) hits += 1
  }
  return hits / skills.length
}

/** Deterministic + context-weighted scores for display (value, likelihood, difficulty). */
export function computeStreamScores(input: StreamScoreInput, ctx: RsLifeContext): StreamScores {
  const monthly = Math.max(0, input.estimated_monthly_revenue_usd)
  const revenueLog = monthly <= 0 ? 0 : Math.log10(monthly + 1)
  const valueBase = clampScore(revenueLog * 2.2)

  const kindDifficulty: Record<RsStreamKind, number> = {
    service: 4,
    existing: 3,
    product: 6,
    branch: 5,
  }
  const months =
    input.estimated_months ?? (input.kind === 'product' ? 5 : input.kind === 'service' ? 3 : 4)
  const difficultyBase =
    kindDifficulty[input.kind] +
    (input.source === 'ai_branch' ? 1 : 0) +
    Math.min(3, Math.floor(months / 4))

  const overlap = skillOverlapRatio(input.title, input.description, ctx.skills)
  const strengthOverlap = skillOverlapRatio(input.title, input.description, ctx.strengths)
  const fit = overlap * 0.65 + strengthOverlap * 0.35

  let probabilityBase = 4.5 + fit * 4
  if (input.source === 'user') probabilityBase += 1.2
  if (input.source === 'ai_branch') probabilityBase -= 0.8
  if (monthly > 25_000) probabilityBase -= 1
  if (monthly > 0 && monthly < 4_000) probabilityBase += 0.5

  const value_score = clampScore(valueBase)
  const difficulty = clampScore(difficultyBase)
  const probability = clampScore(probabilityBase)

  const rationale = [
    input.source === 'user'
      ? 'Grounded in your write-up.'
      : 'Predictive branch from a stream you named.',
    `Value ${value_score}/10 from ~$${Math.round(monthly).toLocaleString()}/mo potential.`,
    `Likelihood ${probability}/10 (${Math.round(fit * 100)}% skill fit).`,
    `Difficulty ${difficulty}/10 (${months} mo horizon, ${input.kind}).`,
  ].join(' ')

  return {
    difficulty,
    probability,
    value_score,
    estimated_months: months,
    rationale,
  }
}

export function rankCompositeScore(scores: StreamScores): number {
  return scores.value_score * scores.probability - scores.difficulty * 0.55
}

/** Blend deterministic scores with model priority / hints from strategic analyze. */
export function scoresWithModelHints(
  base: StreamScores,
  hints: {
    priorityRank: number
    streamCount: number
    difficultyHint?: number
    probabilityHint?: number
    fitNote?: string
    cluster?: string
  }
): StreamScores {
  const difficulty =
    hints.difficultyHint != null ? clampScore(hints.difficultyHint) : base.difficulty
  const probability =
    hints.probabilityHint != null ? clampScore(hints.probabilityHint) : base.probability

  const rankBoost = Math.max(0, hints.streamCount - hints.priorityRank)
  const value_score = clampScore(base.value_score + Math.min(2, rankBoost * 0.25))

  const parts = [
    hints.fitNote?.trim(),
    hints.cluster ? `Cluster: ${hints.cluster}.` : null,
    `Priority #${hints.priorityRank} of ${hints.streamCount}.`,
    `Value ${value_score}/10.`,
    `Likelihood ${probability}/10.`,
    `Difficulty ${difficulty}/10.`,
  ].filter(Boolean)

  return {
    difficulty,
    probability,
    value_score,
    estimated_months: base.estimated_months,
    rationale: parts.join(' '),
  }
}
