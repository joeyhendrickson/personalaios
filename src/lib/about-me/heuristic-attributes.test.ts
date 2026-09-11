import { describe, expect, it } from 'vitest'
import {
  extractHeuristicAttributes,
  formatAttributeAssumptions,
  mergePersonalityAttributes,
} from './heuristic-attributes'

describe('extractHeuristicAttributes', () => {
  it('connects repeating document patterns to named attributes', () => {
    const attributes = extractHeuristicAttributes([
      {
        title: 'Journal',
        file_name: 'journal.md',
        content_text:
          'Looking back, I journal every week. I want to understand why I am here and what matters. I stay the course even when the long-game is slow.',
      },
      {
        title: 'Bio',
        file_name: 'bio.txt',
        content_text:
          'I built a company and launched a product. I am committed to the long-game and I write to figure myself out.',
      },
    ])

    const names = attributes.map((a) => a.name)
    expect(names).toEqual(expect.arrayContaining(['steadfast', 'reflective', 'builder']))
    expect(attributes.every((a) => a.assumption && a.evidence)).toBe(true)
    expect(formatAttributeAssumptions(attributes)).toContain('steadfast')
  })

  it('does not invent attributes from empty text', () => {
    expect(
      extractHeuristicAttributes([{ file_name: 'empty.txt', content_text: 'hello there' }])
    ).toEqual([])
  })
})

describe('mergePersonalityAttributes', () => {
  it('keeps heuristic names and lets stronger generated evidence win', () => {
    const merged = mergePersonalityAttributes(
      [
        {
          name: 'steadfast',
          category: 'drive',
          evidence: 'journal mention',
          confidence: 0.5,
          assumption: 'You stay with a chosen path.',
        },
      ],
      [
        {
          name: 'steadfast',
          category: 'drive',
          evidence: 'clearer quote',
          confidence: 0.8,
          assumption: 'You stay with a chosen path longer than most.',
        },
        {
          name: 'curious',
          category: 'thinking',
          evidence: 'asks why',
          confidence: 0.7,
        },
      ]
    )
    expect(merged.map((a) => a.name)).toEqual(['steadfast', 'curious'])
    expect(merged[0].evidence).toBe('clearer quote')
    expect(merged[0].assumption).toContain('longer')
  })
})
