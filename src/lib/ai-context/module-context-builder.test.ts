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
