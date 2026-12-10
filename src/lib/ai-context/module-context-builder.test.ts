import { describe, expect, it } from 'vitest'
import { buildModuleSummaryForModule } from './module-context-builder'

describe('buildModuleSummaryForModule fitness-tracker', () => {
  it('includes Google Health sleep rows for advisor context', () => {
    const summary = buildModuleSummaryForModule('fitness-tracker', {
      fitness_biometrics: [
        {
          sync_date: '2026-06-19',
          recorded_at: '2026-06-19T12:00:00Z',
          source: 'google_health',
          sleep_hours: 6.25,
          resting_heart_rate: 58,
          steps: 4200,
        },
        {
          sync_date: '2026-06-18',
          recorded_at: '2026-06-18T12:00:00Z',
          source: 'google_health',
          sleep_hours: 7.5,
          resting_heart_rate: 56,
          steps: 8100,
        },
      ],
    })

    expect(summary.hasData).toBe(true)
    expect(summary.objectiveFacts.some((fact) => fact.includes('6.25h sleep'))).toBe(true)
    expect(summary.recentHighlights[0]).toContain('Most recent sleep: 6.3h')
  })
})

describe('buildModuleSummaryForModule about-me', () => {
  it('summarizes archived life documents for advisor context', () => {
    const summary = buildModuleSummaryForModule('about-me', {
      about_me_documents: [
        {
          title: 'College essay',
          file_name: 'essay.md',
          source_type: 'writing',
          word_count: 820,
        },
        {
          title: '2019 resume',
          file_name: 'resume.txt',
          source_type: 'resume',
          word_count: 410,
        },
      ],
    })

    expect(summary.hasData).toBe(true)
    expect(summary.recordCount).toBe(2)
    expect(summary.objectiveFacts.some((fact) => fact.includes('2 About Me documents'))).toBe(true)
    expect(summary.recentHighlights.some((h) => h.includes('writing: 1'))).toBe(true)
    expect(summary.subjectiveNotes[0]).toContain('College essay')
  })

  it('includes a stored personality and zodiac profile', () => {
    const summary = buildModuleSummaryForModule('about-me', {
      about_me_documents: [
        {
          title: 'Bio',
          file_name: 'bio.txt',
          source_type: 'resume',
          word_count: 120,
        },
      ],
      about_me_profiles: [
        {
          personality_summary: 'You are steady and long-game oriented.',
          zodiac_display: 'Capricorn',
          zodiac_source: 'birthdate',
          personality_confidence: 0.92,
          confirmed_interaction_count: 4,
          attributes: [{ name: 'steadfast', category: 'drive' }],
        },
      ],
    })

    expect(summary.hasData).toBe(true)
    expect(summary.objectiveFacts.some((fact) => fact.includes('Capricorn'))).toBe(true)
    expect(summary.subjectiveNotes.some((note) => note.includes('long-game'))).toBe(true)
    expect(summary.recentHighlights.some((h) => h.includes('steadfast'))).toBe(true)
    expect(summary.recentHighlights.some((h) => h.includes('ABOUT ME CONFIRMATION'))).toBe(true)
  })
})

describe('buildModuleSummaryForModule fears-to-action', () => {
  it('summarizes ranked fears and actions for advisor context', () => {
    const summary = buildModuleSummaryForModule('fears-to-action', {
      fears_to_action_sessions: [
        {
          status: 'complete',
          minutes_spent: 18,
          conclusion:
            'You spent 18 minutes ranking 4 actions that protect the visa and the budget.',
        },
      ],
      fears_to_action_fears: [
        { title: 'Going broke', severity: 8, worst_case: 'Run out of runway this year' },
        { title: 'Losing work ethic', severity: 9, worst_case: 'Faith in myself drops' },
      ],
      fears_to_action_actions: [
        {
          title: 'Write this week’s budget',
          kind: 'task',
          priority_score: 18,
          aligned_goal_title: 'Stay solvent',
        },
        { title: 'Apply for visa', kind: 'fire', priority_score: 19.25 },
      ],
    })

    expect(summary.hasData).toBe(true)
    expect(summary.objectiveFacts.some((fact) => fact.includes('2 fears'))).toBe(true)
    expect(summary.subjectiveNotes.some((note) => note.includes('Losing work ethic'))).toBe(true)
    expect(summary.objectiveFacts.some((fact) => fact.includes('Apply for visa'))).toBe(true)
    expect(summary.recentHighlights[0]).toContain('18 minutes')
  })
})

describe('buildModuleSummaryForModule revenue-streamer', () => {
  it('indexes saved revenue mapping, goals, and pursuits for advisor RAG', () => {
    const sessionId = '11111111-1111-4111-8111-111111111111'
    const rootId = '22222222-2222-4222-8222-222222222222'
    const summary = buildModuleSummaryForModule('revenue-streamer', {
      revenue_streamer_sessions: [
        {
          id: sessionId,
          completed_at: '2026-12-01T00:00:00Z',
          stream_text:
            'I could freelance strategy workshops, sell a Notion template pack, and consult for startups on GTM.',
          goal_revenue_usd: 80000,
          goal_months: 12,
        },
      ],
      revenue_streamer_streams: [
        {
          session_id: sessionId,
          id: rootId,
          title: 'Strategy workshops',
          description: 'Facilitate paid half-day workshops for SMB leaders.',
          parent_stream_id: null,
          estimated_monthly_revenue_usd: 6000,
          value_score: 8,
          probability: 7,
          difficulty: 5,
        },
        {
          session_id: sessionId,
          id: '33333333-3333-4333-8333-333333333333',
          title: 'Workshop replay course',
          description: 'Record flagship workshop as async course.',
          parent_stream_id: rootId,
          estimated_monthly_revenue_usd: 2500,
          value_score: 7,
          probability: 6,
          difficulty: 6,
        },
      ],
    })

    expect(summary.hasData).toBe(true)
    expect(summary.subjectiveNotes.some((n) => n.includes('freelance strategy workshops'))).toBe(
      true
    )
    expect(summary.objectiveFacts.some((f) => f.includes('Revenue goal: $80000'))).toBe(true)
    expect(summary.objectiveFacts.some((f) => f.includes('Strategy workshops'))).toBe(true)
    expect(summary.objectiveFacts.some((f) => f.includes('Branch opportunity'))).toBe(true)
    expect(summary.aiSummary).toContain('Revenue Streamer')
  })
})

describe('buildModuleSummaryForModule sobriety-tracker', () => {
  it('summarizes sober vs drinking days and influence places', () => {
    const summary = buildModuleSummaryForModule('sobriety-tracker', {
      sobriety_daily_logs: [
        { log_date: '2026-08-13', drank: false, drink_count: 0 },
        { log_date: '2026-08-10', drank: true, drink_count: 3, notes: 'after work' },
      ],
      sobriety_influence_places: [
        { merchant_name: "Joe's Pub", highlighted: true, user_confirmed: true },
      ],
      sobriety_decision_logs: [
        {
          drink_date: '2026-08-10',
          day_offset: 1,
          has_rumination: true,
          content: 'Kept replaying the night',
        },
      ],
    })

    expect(summary.hasData).toBe(true)
    expect(summary.objectiveFacts.some((fact) => fact.includes('1 sober day'))).toBe(true)
    expect(summary.objectiveFacts.some((fact) => fact.includes('Drank 3 on 2026-08-10'))).toBe(true)
    expect(summary.recentHighlights.some((h) => h.includes("Joe's Pub"))).toBe(true)
    expect(summary.subjectiveNotes.some((n) => n.includes('rumination'))).toBe(true)
  })
})
