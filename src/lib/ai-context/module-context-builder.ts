/**
 * Deterministic extractors: turn raw module rows into Advisor-ready summaries.
 * Includes objective facts and subjective user-provided content.
 */
import { formatAboutMeConfirmationGuidance } from '@/lib/about-me/confirmation'
import type { ModuleContextSummary } from '@/types/context-cache'
import type { BudgetContextData, RawUserData } from './fetch-user-data'
import { getModuleCategories } from './module-mappings'

const MAX_STRING = 200
const MAX_ITEMS = 5

function str(v: unknown, max = MAX_STRING): string {
  if (v == null) return ''
  const s = typeof v === 'string' ? v : JSON.stringify(v)
  return s.length > max ? `${s.slice(0, max)}…` : s
}

function pickRows(
  data: Record<string, unknown[]>,
  ...tableNames: string[]
): Record<string, unknown>[] {
  for (const name of tableNames) {
    const rows = data[name]
    if (rows?.length) return rows as Record<string, unknown>[]
  }
  return []
}

function emptySummary(moduleId: string): ModuleContextSummary {
  return {
    moduleId,
    hasData: false,
    recordCount: 0,
    categories: getModuleCategories(moduleId),
    objectiveFacts: [],
    subjectiveNotes: [],
    recentHighlights: [],
  }
}

function extractBudgetOptimizer(
  moduleId: string,
  data: Record<string, unknown[]>,
  budget: BudgetContextData | undefined
): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const goals = pickRows(data, 'budget_goals')
  const insights = pickRows(data, 'budget_insights')
  const expectedIncome = pickRows(data, 'expected_income')
  const expectedExpenses = pickRows(data, 'expected_expenses')
  const manualAccounts = pickRows(data, 'manual_accounts')

  summary.recordCount =
    goals.length +
    insights.length +
    expectedIncome.length +
    expectedExpenses.length +
    manualAccounts.length +
    (budget?.transactions.length ?? 0)

  if (summary.recordCount === 0) return summary
  summary.hasData = true

  for (const g of goals.slice(0, MAX_ITEMS)) {
    summary.objectiveFacts.push(
      `Budget goal: ${str(g.title)} — target ${str(g.target_value)} ${str(g.target_unit || g.goal_category || '')}`.trim()
    )
  }

  for (const inc of expectedIncome.slice(0, 3)) {
    summary.objectiveFacts.push(
      `Expected income: ${str(inc.category)} $${Number(inc.amount || 0).toFixed(0)}/${str(inc.frequency || 'month')}`
    )
  }
  for (const exp of expectedExpenses.slice(0, 3)) {
    summary.objectiveFacts.push(
      `Expected expense: ${str(exp.category)} $${Number(exp.amount || 0).toFixed(0)}/${str(exp.frequency || 'month')}`
    )
  }

  if (budget?.monthIncome != null) {
    summary.objectiveFacts.push(
      `Last 30 days income (transactions): $${budget.monthIncome.toFixed(0)}`
    )
  }
  if (budget?.monthExpenses != null) {
    summary.objectiveFacts.push(
      `Last 30 days spending (transactions): $${budget.monthExpenses.toFixed(0)}`
    )
  }
  if (budget?.monthNet != null) {
    summary.objectiveFacts.push(
      `Last 30 days net (income − expenses − transfers): $${budget.monthNet.toFixed(0)}`
    )
  }
  if (budget?.transferTotal && budget.transferTotal > 0) {
    summary.objectiveFacts.push(`Total transfers out (30d): $${budget.transferTotal.toFixed(0)}`)
  }
  if (budget?.overridesAppliedCount && budget.overridesAppliedCount > 0) {
    summary.objectiveFacts.push(
      `${budget.overridesAppliedCount} transaction(s) use your income/expense/transfer overrides from Budget Manager`
    )
  }
  if (budget?.topSpendingCategories?.length) {
    summary.objectiveFacts.push(
      `Top spending categories: ${budget.topSpendingCategories.join(', ')}`
    )
  }
  if (budget?.tradingTransferTotal && budget.tradingTransferTotal > 0) {
    summary.objectiveFacts.push(
      `Transfers to trading/investment platforms (30d): $${budget.tradingTransferTotal.toFixed(0)}`
    )
  }
  if (budget?.recentTransactions?.length) {
    summary.recentHighlights.push(
      ...budget.recentTransactions
        .slice(0, 8)
        .map(
          (t) =>
            `${t.date}: ${t.name} $${Math.abs(t.amount).toFixed(0)}${t.kind ? ` (${t.kind})` : ''}${t.category ? ` [${t.category}]` : ''}`
        )
    )
  }

  if (budget?.transactionCount != null && budget.transactionCount > 0) {
    const range =
      budget.dateRangeStart && budget.dateRangeEnd
        ? `${budget.dateRangeStart} to ${budget.dateRangeEnd}`
        : 'recent period'
    summary.objectiveFacts.push(
      `${budget.transactionCount} bank transaction(s) loaded for ${range} (Budget Master / Plaid)`
    )
  }

  if (budget?.verifiedPeriods?.length) {
    for (const period of budget.verifiedPeriods.slice(0, 3)) {
      summary.objectiveFacts.push(
        `Verified snapshot ${period.start_date}→${period.end_date}: ${period.transaction_count} txns, net $${period.totals.net.toFixed(0)}, outflow $${period.totals.total_outflow_abs.toFixed(0)}`
      )
      if (period.top_merchants_or_names.length) {
        summary.objectiveFacts.push(
          `Verified merchants (${period.start_date}→${period.end_date}): ${period.top_merchants_or_names
            .slice(0, 8)
            .map((m) => `${m.label} $${m.total_abs.toFixed(0)} (${m.count}x)`)
            .join(', ')}`
        )
      }
    }
  }

  if (budget?.merchantRollups?.length) {
    summary.objectiveFacts.push(
      `Merchant totals (loaded range): ${budget.merchantRollups
        .slice(0, 12)
        .map((m) => `${m.label} $${m.total_abs.toFixed(0)} (${m.count}x)`)
        .join(', ')}`
    )
  }

  if (budget?.queryMatchedTransactions?.length) {
    summary.objectiveFacts.push(
      `Matched user query: ${budget.queryMatchedTransactions.length} transaction(s), total $${(budget.queryMatchedTotal ?? 0).toFixed(0)}`
    )
    summary.recentHighlights.unshift(
      ...budget.queryMatchedTransactions
        .slice(0, 12)
        .map(
          (t) =>
            `MATCH ${t.date}: ${t.name} $${Math.abs(t.amount).toFixed(0)}${t.kind ? ` (${t.kind})` : ''}${t.category ? ` [${t.category}]` : ''}`
        )
    )
  }

  for (const i of insights.slice(0, 3)) {
    summary.subjectiveNotes.push(`${str(i.title)}: ${str(i.description, 150)}`)
  }

  for (const a of manualAccounts.slice(0, 3)) {
    summary.objectiveFacts.push(
      `Manual account ${str(a.institution_name)} (${str(a.account_type)}): $${Number(a.amount || 0).toFixed(0)}`
    )
  }

  return summary
}

function extractDayTrader(moduleId: string, data: Record<string, unknown[]>): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const analyses = pickRows(data, 'trading_analyses')
  summary.recordCount = analyses.length
  if (!analyses.length) return summary
  summary.hasData = true

  for (const a of analyses.slice(0, MAX_ITEMS)) {
    const symbol = str(a.stock_symbol || a.name)
    const power = a.buying_power != null ? `$${Number(a.buying_power).toFixed(0)} buying power` : ''
    const investor = str(a.investor_type, 40)
    summary.objectiveFacts.push(
      `Analysis: ${symbol}${power ? ` — ${power}` : ''}${investor ? ` (${investor})` : ''}`.trim()
    )
    const events = a.event_monitoring as { selectedEvents?: string[] } | null
    if (events?.selectedEvents?.length) {
      summary.subjectiveNotes.push(
        `Watching events: ${events.selectedEvents.slice(0, 4).join(', ')}`
      )
    }
    const results = a.analysis_results as { summary?: string; thesis?: string } | null
    if (results?.thesis) summary.subjectiveNotes.push(`Thesis: ${str(results.thesis, 150)}`)
    if (results?.summary) summary.recentHighlights.push(str(results.summary, 150))
  }
  return summary
}

function sortBiometricRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return [...rows].sort((a, b) => {
    const dateA = String(a.sync_date || a.recorded_at || a.created_at || '')
    const dateB = String(b.sync_date || b.recorded_at || b.created_at || '')
    if (dateA !== dateB) return dateB.localeCompare(dateA)
    return String(b.recorded_at || b.created_at || '').localeCompare(
      String(a.recorded_at || a.created_at || '')
    )
  })
}

function fmtMetric(value: unknown, suffix = ''): string | null {
  if (value == null || value === '') return null
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return null
  return `${suffix ? n + suffix : n}`
}

function extractFitness(moduleId: string, data: Record<string, unknown[]>): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const goals = pickRows(data, 'fitness_goals')
  const biometrics = sortBiometricRows(pickRows(data, 'fitness_biometrics'))
  const energy = pickRows(data, 'fitness_energy_history')
  const nutrition = pickRows(data, 'daily_nutrition')

  summary.recordCount = goals.length + biometrics.length + energy.length + nutrition.length
  if (summary.recordCount === 0) return summary
  summary.hasData = true

  for (const g of goals.slice(0, MAX_ITEMS)) {
    summary.objectiveFacts.push(
      `Fitness goal: ${str(g.title || g.goal_type)} — ${str(g.current_value)}/${str(g.target_value)} ${str(g.target_unit || '')}`.trim()
    )
  }

  const googleRows = biometrics.filter(
    (row) => row.source === 'google_health' || row.sync_date != null
  )
  const dailyRows = (googleRows.length ? googleRows : biometrics).slice(0, 7)

  for (const row of dailyRows) {
    const date = str(row.sync_date || row.recorded_at, 32)
    const source = str(row.source || (row.sync_date ? 'google_health' : 'manual'), 24)
    const parts: string[] = []
    const sleep = fmtMetric(row.sleep_hours, 'h sleep')
    const rhr = fmtMetric(row.resting_heart_rate, ' bpm RHR')
    const steps = fmtMetric(row.steps, ' steps')
    if (sleep) parts.push(sleep)
    if (rhr) parts.push(rhr)
    if (steps) parts.push(steps)
    const stress = fmtMetric(row.stress_level_1_10, '/10 stress')
    const energySelf = fmtMetric(row.energy_level_self_1_10, '/10 self energy')
    if (stress) parts.push(stress)
    if (energySelf) parts.push(energySelf)
    if (parts.length) {
      summary.objectiveFacts.push(`${date} (${source}): ${parts.join(', ')}`)
    }
    if (row.notes) summary.subjectiveNotes.push(str(row.notes))
  }

  const latestSleep = dailyRows.find((row) => {
    const hours = Number(row.sleep_hours)
    return Number.isFinite(hours) && hours > 0 && hours <= 16
  })
  if (latestSleep) {
    summary.recentHighlights.unshift(
      `Most recent sleep: ${Number(latestSleep.sleep_hours).toFixed(1)}h on ${str(latestSleep.sync_date || latestSleep.recorded_at, 32)}`
    )
  }

  const latestEnergy = energy[0]
  if (latestEnergy) {
    summary.objectiveFacts.push(
      `Energy score ${str(latestEnergy.energy_score ?? latestEnergy.computed_energy_score)}; stress ${str(latestEnergy.stress_score ?? latestEnergy.computed_stress_score)}`
    )
  }
  if (nutrition[0]) {
    const n = nutrition[0]
    summary.objectiveFacts.push(
      `Recent nutrition: ${str(n.calories)} cal, protein ${str(n.protein_g)}g`
    )
  }
  return summary
}

function extractRelationships(
  moduleId: string,
  data: Record<string, unknown[]>
): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const rels = pickRows(data, 'relationships')
  const notes = pickRows(data, 'relationship_notes')
  const summaries = pickRows(data, 'relationship_summaries')

  summary.recordCount = rels.length + notes.length + summaries.length
  if (summary.recordCount === 0) return summary
  summary.hasData = true

  for (const r of rels.slice(0, MAX_ITEMS)) {
    summary.objectiveFacts.push(
      `${str(r.name)} (${str(r.relationship_type)}) — last contact ${str(r.last_contact_date || r.last_interaction)}`
    )
    if (r.vision) summary.subjectiveNotes.push(`${str(r.name)} vision: ${str(r.vision, 120)}`)
    if (r.notes) summary.subjectiveNotes.push(`${str(r.name)} notes: ${str(r.notes, 120)}`)
    if (r.interests)
      summary.subjectiveNotes.push(`${str(r.name)} interests: ${str(r.interests, 80)}`)
  }
  for (const s of summaries.slice(0, 2)) {
    summary.subjectiveNotes.push(str(s.summary || s.content, 150))
  }
  return summary
}

function extractDating(moduleId: string, data: Record<string, unknown[]>): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const prospects = pickRows(data, 'dating_prospects')
  const criteria = pickRows(data, 'dating_partner_criteria')

  summary.recordCount = prospects.length + criteria.length
  if (summary.recordCount === 0) return summary
  summary.hasData = true

  for (const p of prospects.slice(0, 3)) {
    summary.subjectiveNotes.push(
      `Prospect: positive ${str(p.positive_qualities, 80)}; concerns ${str(p.toxic_qualities, 80)}`
    )
    if (p.feels_known != null) {
      summary.subjectiveNotes.push(`Feels known rating: ${str(p.feels_known)}`)
    }
    if (p.notes) summary.subjectiveNotes.push(str(p.notes, 120))
  }
  if (criteria[0]?.summary) {
    summary.subjectiveNotes.push(`Partner criteria: ${str(criteria[0].summary, 150)}`)
  }
  return summary
}

function extractFocus(moduleId: string, data: Record<string, unknown[]>): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const fears = pickRows(data, 'user_fears_insights')
  const convos = pickRows(data, 'focus_conversations')
  const analyses = pickRows(data, 'focus_analyses')

  summary.recordCount = fears.length + convos.length + analyses.length
  if (summary.recordCount === 0) return summary
  summary.hasData = true

  for (const f of fears.slice(0, 3)) {
    summary.subjectiveNotes.push(`Fear (${str(f.fear_type)}): ${str(f.description, 120)}`)
    if (f.coping_strategies)
      summary.subjectiveNotes.push(`Coping: ${str(f.coping_strategies, 100)}`)
  }
  for (const c of convos.slice(0, 2)) {
    summary.subjectiveNotes.push(`User shared: ${str(c.user_message, 120)}`)
  }
  if (analyses[0]?.problematic_apps) {
    summary.objectiveFacts.push(`Problematic apps: ${str(analyses[0].problematic_apps, 100)}`)
  }
  return summary
}

function extractNarrative(moduleId: string, data: Record<string, unknown[]>): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const sessions = pickRows(data, 'narrative_integration_sessions')
  const events = pickRows(data, 'narrative_integration_events')

  summary.recordCount = sessions.length + events.length
  if (summary.recordCount === 0) return summary
  summary.hasData = true

  const latest = sessions[0]
  if (latest) {
    summary.subjectiveNotes.push(
      `Present state: emotional ${str(latest.emotional_state)}, stress ${str(latest.stress_level)}/10, rumination ${str(latest.rumination_level)}/10`
    )
    if (latest.meaning_statement)
      summary.subjectiveNotes.push(`Meaning: ${str(latest.meaning_statement, 150)}`)
    if (latest.user_goal)
      summary.subjectiveNotes.push(`Session goal: ${str(latest.user_goal, 120)}`)
  }
  for (const e of events.slice(0, 2)) {
    summary.subjectiveNotes.push(
      `Past event: ${str(e.title || e.event_description, 80)} — impact ${str(e.emotional_impact, 80)}`
    )
  }
  return summary
}

function extractSobriety(moduleId: string, data: Record<string, unknown[]>): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const logs = pickRows(data, 'sobriety_daily_logs')
  const decisions = pickRows(data, 'sobriety_decision_logs')
  const places = pickRows(data, 'sobriety_influence_places')
  const badges = pickRows(data, 'sobriety_user_badges')

  summary.recordCount = logs.length + decisions.length + places.length + badges.length
  if (summary.recordCount === 0) return summary
  summary.hasData = true

  const soberDays = logs.filter((l) => l.drank === false).length
  const drinkDays = logs.filter((l) => l.drank === true)
  summary.objectiveFacts.push(
    `Sobriety logs: ${soberDays} sober day(s), ${drinkDays.length} drinking day(s) in recent history`
  )
  for (const log of drinkDays.slice(0, 3)) {
    summary.objectiveFacts.push(
      `Drank ${str(log.drink_count)} on ${str(log.log_date)}${log.notes ? ` — ${str(log.notes, 80)}` : ''}`
    )
  }
  const highlighted = places.filter((p) => p.highlighted || p.user_confirmed)
  if (highlighted.length) {
    summary.recentHighlights.push(
      `Influence places: ${highlighted
        .slice(0, 5)
        .map((p) => str(p.merchant_name, 40))
        .join(', ')}`
    )
  }
  for (const d of decisions.slice(0, 3)) {
    summary.subjectiveNotes.push(
      `Decision ${str(d.drink_date)} +${str(d.day_offset)}d${d.has_rumination ? ' (rumination)' : ''}: ${str(d.content, 120)}`
    )
  }
  if (badges.length) {
    summary.recentHighlights.push(`Sobriety badges earned: ${badges.length}`)
  }
  return summary
}

function extractGratitude(moduleId: string, data: Record<string, unknown[]>): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const entries = pickRows(data, 'gratitude_journal_entries')
  summary.recordCount = entries.length
  if (!entries.length) return summary
  summary.hasData = true

  for (const e of entries.slice(0, 3)) {
    const items = Array.isArray(e.gratitude_items)
      ? (e.gratitude_items as string[]).slice(0, 3)
      : []
    summary.subjectiveNotes.push(
      `${str(e.entry_date)} mood ${str(e.mood_rating)}/5: ${items.join('; ') || str(e.reflection, 120)}`
    )
  }
  return summary
}

function extractAboutMe(moduleId: string, data: Record<string, unknown[]>): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const documents = pickRows(data, 'about_me_documents')
  const profiles = pickRows(data, 'about_me_profiles')
  const profile = profiles[0] as Record<string, unknown> | undefined

  summary.recordCount = documents.length + (profile ? 1 : 0)
  if (!documents.length && !profile) return summary
  summary.hasData = true

  const totalWords = documents.reduce((sum, row) => sum + (Number(row.word_count) || 0), 0)
  if (documents.length) {
    summary.objectiveFacts.push(
      `${documents.length} About Me document${documents.length === 1 ? '' : 's'} indexed (${totalWords} words)`
    )
  }

  const bySource = new Map<string, number>()
  for (const row of documents) {
    const source = str(row.source_type || 'other', 40) || 'other'
    bySource.set(source, (bySource.get(source) ?? 0) + 1)
  }
  const sourceLine = [...bySource.entries()]
    .map(([source, n]) => `${source}: ${n}`)
    .slice(0, 6)
    .join(', ')
  if (sourceLine) summary.recentHighlights.push(`Sources: ${sourceLine}`)

  const latest = documents[0]
  if (latest) {
    summary.subjectiveNotes.push(
      `Latest: ${str(latest.title || latest.file_name, 80)} (${str(latest.source_type, 24)})`
    )
  }

  if (profile?.personality_summary) {
    summary.subjectiveNotes.push(str(profile.personality_summary, 500))
  }
  const attributes = Array.isArray(profile?.attributes) ? profile.attributes : []
  const attributeNames = attributes
    .map((item) => {
      if (!item || typeof item !== 'object') return ''
      const name = (item as { name?: unknown }).name
      return typeof name === 'string' ? name : ''
    })
    .filter(Boolean)
    .slice(0, 8)
  if (attributeNames.length) {
    const assumptionLine = attributes
      .map((item) => {
        if (!item || typeof item !== 'object') return ''
        const row = item as { name?: unknown; assumption?: unknown }
        if (typeof row.name !== 'string') return ''
        return typeof row.assumption === 'string' ? `${row.name}: ${row.assumption}` : row.name
      })
      .filter(Boolean)
      .slice(0, 6)
      .join(' | ')
    summary.recentHighlights.push(
      `Personality attributes: ${assumptionLine || attributeNames.join(', ')}`
    )
  }
  const confidence =
    typeof profile?.personality_confidence === 'number' ? Number(profile.personality_confidence) : 0
  const confirmations =
    typeof profile?.confirmed_interaction_count === 'number'
      ? Number(profile.confirmed_interaction_count)
      : 0
  const confirmationGuidance = formatAboutMeConfirmationGuidance({
    personalityConfidence: confidence,
    confirmationCount: confirmations,
    attributes: attributeNames,
    myersBriggs: typeof profile?.myers_briggs === 'string' ? profile.myers_briggs : null,
  })
  if (confirmationGuidance) summary.recentHighlights.push(confirmationGuidance)
  if (typeof profile?.myers_briggs === 'string' && profile.myers_briggs) {
    summary.objectiveFacts.push(
      `Myers-Briggs assumption after confirmed chats: ${str(profile.myers_briggs, 8)}`
    )
  }
  if (typeof profile?.zodiac_display === 'string' && profile.zodiac_display) {
    summary.objectiveFacts.push(
      `Astrological sign from About Me documents: ${str(profile.zodiac_display, 24)} (${str(profile.zodiac_source || 'unknown', 24)})`
    )
  } else if (profile) {
    summary.objectiveFacts.push('No birthdate or astrological sign found in About Me documents')
  }

  return summary
}

function extractWriteInMyVoice(
  moduleId: string,
  data: Record<string, unknown[]>
): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const profiles = pickRows(data, 'write_in_my_voice_profiles')
  const samples = pickRows(data, 'write_in_my_voice_samples')
  const drafts = pickRows(data, 'write_in_my_voice_drafts')

  summary.recordCount = profiles.length + samples.length + drafts.length
  if (!summary.recordCount) return summary
  summary.hasData = true

  const profile = profiles[0] as Record<string, unknown> | undefined
  const vp = profile?.voice_profile as Record<string, unknown> | undefined
  if (vp) {
    summary.objectiveFacts.push(
      `Writing voice: ${str(vp.tone)} tone, ${str(vp.writing_style)} style`
    )
    const themes = Array.isArray(vp.common_themes) ? (vp.common_themes as string[]) : []
    if (themes.length)
      summary.recentHighlights.push(`Voice themes: ${themes.slice(0, 5).join(', ')}`)
  }

  summary.objectiveFacts.push(`${samples.length} writing samples indexed`)
  if (drafts.length) {
    const latest = drafts[0] as Record<string, unknown>
    summary.recentHighlights.push(
      `Latest draft (${str(latest.material_type)}): ${str(latest.prompt, 80)}`
    )
  }

  return summary
}

function extractGrocery(moduleId: string, data: Record<string, unknown[]>): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const receipts = pickRows(data, 'grocery_receipts')
  const items = pickRows(data, 'grocery_items')
  const prefs = pickRows(data, 'grocery_preferences')

  summary.recordCount = receipts.length + items.length
  if (summary.recordCount === 0 && !prefs.length) return summary
  summary.hasData = true

  for (const r of receipts.slice(0, 3)) {
    summary.objectiveFacts.push(
      `Receipt ${str(r.store_name || r.merchant)} ${str(r.purchase_date || r.date)}: $${Number(r.total_amount || 0).toFixed(2)}`
    )
  }
  const itemNames = items
    .slice(0, 8)
    .map((i) => str(i.name || i.item_name, 40))
    .filter(Boolean)
  if (itemNames.length) {
    summary.recentHighlights.push(`Recent purchases: ${itemNames.join(', ')}`)
  }
  if (prefs[0]) {
    summary.subjectiveNotes.push(
      `Dietary prefs: ${str(prefs[0].dietary_restrictions || prefs[0].preferences, 100)}`
    )
  }
  return summary
}

function extractCalendar(moduleId: string, data: Record<string, unknown[]>): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const prefs = pickRows(data, 'calendar_preferences')
  const connections = pickRows(data, 'calendar_connections')

  summary.recordCount = prefs.length + connections.length
  if (summary.recordCount === 0) return summary
  summary.hasData = true

  if (connections[0]?.connected_email) {
    summary.objectiveFacts.push(`Calendar connected: ${str(connections[0].connected_email)}`)
  }
  const p = prefs[0]
  if (p) {
    const windows = p.time_windows as unknown[] | undefined
    summary.objectiveFacts.push(
      `Schedule windows: ${str(p.days)} ${p.start_hour}:00–${p.end_hour}:00${windows?.length ? ` (${windows.length} custom windows)` : ''}`
    )
  }
  return summary
}

function extractHabitMaster(
  moduleId: string,
  data: Record<string, unknown[]>
): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const habits = pickRows(data, 'habit_master_habits')
  const streaks = pickRows(data, 'habit_master_streaks')

  summary.recordCount = habits.length
  if (!habits.length) return summary
  summary.hasData = true

  for (const h of habits.slice(0, MAX_ITEMS)) {
    summary.objectiveFacts.push(`Habit: ${str(h.title || h.name)}`)
    if (h.personal_value) summary.subjectiveNotes.push(`Value: ${str(h.personal_value, 100)}`)
    if (h.reframe_statement)
      summary.subjectiveNotes.push(`Reframe: ${str(h.reframe_statement, 100)}`)
  }
  if (streaks[0]?.current_streak) {
    summary.objectiveFacts.push(`Longest active streak: ${str(streaks[0].current_streak)} days`)
  }
  return summary
}

function extractResumeBuilder(
  moduleId: string,
  data: Record<string, unknown[]>
): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const sources = pickRows(data, 'resume_builder_sources')
  const generations = [...pickRows(data, 'resume_builder_generations')].sort((a, b) =>
    String(b.created_at || '').localeCompare(String(a.created_at || ''))
  )

  summary.recordCount = sources.length + generations.length
  if (summary.recordCount === 0) return summary
  summary.hasData = true

  summary.objectiveFacts.push(
    `Resume library: ${sources.length} saved resume${sources.length === 1 ? '' : 's'}`
  )

  const latest = generations[0]
  if (latest) {
    const strategy = latest.strategy as { match_score?: number } | undefined
    summary.objectiveFacts.push(
      `Latest tailored resume: ${str(latest.target_role, 80)}${latest.company_name ? ` @ ${str(latest.company_name, 40)}` : ''}${strategy?.match_score != null ? ` (${strategy.match_score}% fit)` : ''}`
    )
    const doc = latest.resume_document as { headline?: string } | undefined
    if (doc?.headline) summary.recentHighlights.push(str(doc.headline, 120))
  }

  return summary
}

function extractDemonSlayer(
  moduleId: string,
  data: Record<string, unknown[]>
): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const sessions = [...pickRows(data, 'demon_slayer_sessions')].sort((a, b) =>
    String(b.updated_at || b.completed_at || b.created_at || '').localeCompare(
      String(a.updated_at || a.completed_at || a.created_at || '')
    )
  )
  summary.recordCount = sessions.length
  if (sessions.length === 0) return summary
  summary.hasData = true
  const latest = sessions[0] as Record<string, unknown>
  const phase = (latest.phase_data as Record<string, unknown> | undefined) ?? {}
  summary.objectiveFacts.push(
    `Demon Slayer: ${sessions.length} session(s)${latest.days_inactive_at_start ? `, last run after ${str(latest.days_inactive_at_start)} days quiet` : ''}`
  )
  if (phase.protected_fear) {
    summary.subjectiveNotes.push(`Protected fear: ${str(phase.protected_fear, 140)}`)
  }
  if (latest.conclusion) summary.recentHighlights.push(str(latest.conclusion, 180))
  return summary
}

function extractFearsToAction(
  moduleId: string,
  data: Record<string, unknown[]>
): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const sessions = [...pickRows(data, 'fears_to_action_sessions')].sort((a, b) =>
    String(b.updated_at || b.completed_at || b.created_at || '').localeCompare(
      String(a.updated_at || a.completed_at || a.created_at || '')
    )
  )
  const fears = pickRows(data, 'fears_to_action_fears')
  const actions = pickRows(data, 'fears_to_action_actions')

  summary.recordCount = sessions.length + fears.length + actions.length
  if (summary.recordCount === 0) return summary
  summary.hasData = true

  const latest = sessions[0]
  if (latest) {
    summary.objectiveFacts.push(
      `Fears to Action: ${fears.length} fears, ${actions.length} actions${latest.minutes_spent ? `, ${str(latest.minutes_spent)} minutes` : ''}`
    )
    if (latest.conclusion) {
      summary.recentHighlights.push(str(latest.conclusion, 180))
    }
  }

  const rankedFears = [...fears].sort((a, b) => Number(b.severity ?? 0) - Number(a.severity ?? 0))
  for (const fear of rankedFears.slice(0, 3)) {
    summary.subjectiveNotes.push(`Fear (${str(fear.severity)}/10): ${str(fear.title, 120)}`)
    if (fear.worst_case) summary.subjectiveNotes.push(`Worst case: ${str(fear.worst_case, 120)}`)
  }

  const rankedActions = [...actions].sort(
    (a, b) => Number(b.priority_score ?? 0) - Number(a.priority_score ?? 0)
  )
  for (const action of rankedActions.slice(0, 4)) {
    summary.objectiveFacts.push(
      `Action (${str(action.kind)}): ${str(action.title, 100)}${action.aligned_goal_title ? ` → ${str(action.aligned_goal_title, 60)}` : ''}`
    )
  }
  return summary
}

function extractRevenueStreamer(
  moduleId: string,
  data: Record<string, unknown[]>
): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  const sessions = [...pickRows(data, 'revenue_streamer_sessions')].sort((a, b) =>
    String(b.updated_at || b.completed_at || b.created_at || '').localeCompare(
      String(a.updated_at || a.completed_at || a.created_at || '')
    )
  )
  const streamRows = pickRows(data, 'revenue_streamer_streams')
  summary.recordCount = sessions.length + streamRows.length
  if (summary.recordCount === 0) return summary
  summary.hasData = true

  const savedSessions = sessions.filter((s) => s.completed_at)
  const catalogSessions = (savedSessions.length > 0 ? savedSessions : sessions).slice(0, 5)

  const streamsBySession = new Map<string, Record<string, unknown>[]>()
  for (const row of streamRows) {
    const sessionId = str(row.session_id, 80)
    if (!sessionId) continue
    const list = streamsBySession.get(sessionId) ?? []
    list.push(row)
    streamsBySession.set(sessionId, list)
  }

  const catalogStreamCount = catalogSessions.reduce(
    (n, sess) => n + (streamsBySession.get(str(sess.id, 80))?.length ?? 0),
    0
  )
  summary.aiSummary = `User explored ${catalogStreamCount} revenue stream(s) across ${catalogSessions.length} Revenue Streamer session(s), including income ideas, goals, and branch opportunities they saved for advisor use.`

  for (const sess of catalogSessions) {
    const sessionId = str(sess.id, 80)
    const write = str(sess.stream_text, 650)
    if (write) {
      summary.subjectiveNotes.push(
        sess.completed_at
          ? `Saved revenue mapping (user's own words): ${write}`
          : `Revenue mapping draft: ${write}`
      )
    }

    if (sess.goal_revenue_usd != null && sess.goal_revenue_usd !== '') {
      const months = sess.goal_months != null ? `${str(sess.goal_months)} months` : 'open timeline'
      summary.objectiveFacts.push(
        `Revenue goal: $${str(sess.goal_revenue_usd)} target over ${months}`
      )
    }

    const sessStreams = streamsBySession.get(sessionId) ?? []
    const roots = sessStreams.filter((s) => !s.parent_stream_id)
    const rankedRoots = [...roots].sort(
      (a, b) =>
        Number(b.value_score ?? 0) * Number(b.probability ?? 0) -
        Number(a.value_score ?? 0) * Number(a.probability ?? 0)
    )

    for (const stream of rankedRoots.slice(0, 8)) {
      const streamId = str(stream.id, 80)
      const monthly = stream.estimated_monthly_revenue_usd
      const monthlyLabel =
        monthly != null && monthly !== ''
          ? `~$${Math.round(Number(monthly)).toLocaleString()}/mo`
          : 'monthly potential TBD'
      summary.objectiveFacts.push(
        `Revenue pursuit: ${str(stream.title, 100)} — ${str(stream.description, 200)} (${monthlyLabel}; value ${str(stream.value_score)}/10, likelihood ${str(stream.probability)}/10, difficulty ${str(stream.difficulty)}/10)`
      )

      const branches = sessStreams.filter((b) => str(b.parent_stream_id, 80) === streamId)
      for (const branch of branches.slice(0, 2)) {
        const branchMonthly = branch.estimated_monthly_revenue_usd
        const branchMonthlyLabel =
          branchMonthly != null && branchMonthly !== ''
            ? `~$${Math.round(Number(branchMonthly)).toLocaleString()}/mo`
            : 'monthly TBD'
        summary.objectiveFacts.push(
          `Branch opportunity from "${str(stream.title, 60)}": ${str(branch.title, 90)} — ${str(branch.description, 160)} (${branchMonthlyLabel})`
        )
      }
    }

    if (sess.conclusion) {
      summary.recentHighlights.push(str(sess.conclusion, 200))
    }
    const roadmap = sess.roadmap as { notes?: string } | null | undefined
    if (roadmap?.notes) {
      summary.recentHighlights.push(`Revenue roadmap note: ${str(roadmap.notes, 200)}`)
    }
    const detailed = sess.detailed_plan as { executive_summary?: string } | null | undefined
    if (detailed?.executive_summary) {
      summary.recentHighlights.push(
        `Revenue execution plan: ${str(detailed.executive_summary, 220)}`
      )
    }
  }

  return summary
}

function extractGeneric(moduleId: string, data: Record<string, unknown[]>): ModuleContextSummary {
  const summary = emptySummary(moduleId)
  let count = 0
  for (const [table, rows] of Object.entries(data)) {
    count += rows.length
    for (const row of rows.slice(0, 2)) {
      const r = row as Record<string, unknown>
      const title = r.title || r.name || r.summary
      if (title) summary.recentHighlights.push(`${table}: ${str(title, 100)}`)
    }
  }
  summary.recordCount = count
  summary.hasData = count > 0
  return summary
}

const EXTRACTORS: Record<
  string,
  (
    moduleId: string,
    data: Record<string, unknown[]>,
    budget?: BudgetContextData
  ) => ModuleContextSummary
> = {
  'budget-optimizer': extractBudgetOptimizer,
  'day-trader': (id, d) => extractDayTrader(id, d),
  'fitness-tracker': (id, d) => extractFitness(id, d),
  'relationship-manager': (id, d) => extractRelationships(id, d),
  'dating-manager': (id, d) => extractDating(id, d),
  'focus-enhancer': (id, d) => extractFocus(id, d),
  'narrative-integration': (id, d) => extractNarrative(id, d),
  'gratitude-journal': (id, d) => extractGratitude(id, d),
  'write-in-my-voice': (id, d) => extractWriteInMyVoice(id, d),
  'about-me': (id, d) => extractAboutMe(id, d),
  'sobriety-tracker': (id, d) => extractSobriety(id, d),
  'fears-to-action': (id, d) => extractFearsToAction(id, d),
  'demon-slayer': (id, d) => extractDemonSlayer(id, d),
  'revenue-streamer': (id, d) => extractRevenueStreamer(id, d),
  'resume-builder': (id, d) => extractResumeBuilder(id, d),
  'grocery-optimizer': (id, d) => extractGrocery(id, d),
  'calendar-ai': (id, d) => extractCalendar(id, d),
  'habit-master': (id, d) => extractHabitMaster(id, d),
}

export function buildModuleContextSummaries(raw: RawUserData): ModuleContextSummary[] {
  return raw.moduleData.map(({ module_id, data, total_records }) => {
    const extractor = EXTRACTORS[module_id]
    if (extractor) {
      return extractor(module_id, data, raw.budgetContext)
    }
    const generic = extractGeneric(module_id, data)
    if (total_records > 0 && !generic.hasData) {
      generic.hasData = true
      generic.recordCount = total_records
      generic.objectiveFacts.push(`${Object.keys(data).length} tables, ${total_records} records`)
    }
    return generic
  })
}

export function buildModuleSummaryForModule(
  moduleId: string,
  data: Record<string, unknown[]>,
  budget?: BudgetContextData
): ModuleContextSummary {
  const extractor = EXTRACTORS[moduleId]
  if (extractor) return extractor(moduleId, data, budget)
  return extractGeneric(moduleId, data)
}

export function mergeModuleSummary(
  summaries: ModuleContextSummary[],
  updated: ModuleContextSummary
): ModuleContextSummary[] {
  const index = summaries.findIndex((summary) => summary.moduleId === updated.moduleId)
  if (index === -1) return [...summaries, updated]
  const next = [...summaries]
  next[index] = updated
  return next
}

export function formatModuleContextForPrompt(summaries: ModuleContextSummary[]): string {
  const withData = summaries.filter((s) => s.hasData)
  if (!withData.length) {
    return 'MODULE CONTEXT: No installed modules with stored data yet. Before saying data is missing, remember wearable sleep/steps live in fitness-tracker (Google Health sync) and bank data in budget-optimizer.'
  }

  const blocks = withData.map((s) => {
    const isBudget = s.moduleId === 'budget-optimizer'
    const factLimit = isBudget ? 16 : 8
    const noteLimit = isBudget ? 8 : 6
    const recentLimit = isBudget ? 14 : 5
    const categories = Array.isArray(s.categories) ? s.categories : []
    const objectiveFacts = Array.isArray(s.objectiveFacts) ? s.objectiveFacts : []
    const subjectiveNotes = Array.isArray(s.subjectiveNotes) ? s.subjectiveNotes : []
    const recentHighlights = Array.isArray(s.recentHighlights) ? s.recentHighlights : []
    const lines: string[] = [`### ${s.moduleId} (${categories.slice(0, 3).join(', ')})`]
    if (s.aiSummary && !isBudget) {
      lines.push(`Summary: ${s.aiSummary}`)
    } else {
      if (s.aiSummary && isBudget) {
        lines.push(`Summary (may omit merchants — prefer Facts/Recent below): ${s.aiSummary}`)
      }
      if (objectiveFacts.length) {
        lines.push('Facts: ' + objectiveFacts.slice(0, factLimit).join(' | '))
      }
      if (subjectiveNotes.length) {
        lines.push('User-provided/subjective: ' + subjectiveNotes.slice(0, noteLimit).join(' | '))
      }
      if (recentHighlights.length) {
        lines.push('Recent: ' + recentHighlights.slice(0, recentLimit).join(' | '))
      }
    }
    return lines.join('\n')
  })

  return `MODULE CONTEXT (cite specific facts below when advising — do not invent data):\n${blocks.join('\n\n')}`
}
