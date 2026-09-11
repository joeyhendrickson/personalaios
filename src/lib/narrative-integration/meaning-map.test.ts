import { describe, expect, it } from 'vitest'
import {
  initialEditorRows,
  meaningFromApi,
  meaningsFromApi,
  rowsAfterSavingMeaning,
  upsertSavedMeaningList,
  type MeaningRow,
  type SavedMeaning,
} from './meaning-map'

const saved = (id: string, statement: string): SavedMeaning => ({
  id,
  category: 'Values',
  final_meaning_statement: statement,
  user_selected_meaning: statement,
  updated_at: '2026-09-11T00:00:00.000Z',
})

describe('meaning-map save helpers', () => {
  it('parses a meaning returned from the save API', () => {
    expect(
      meaningFromApi({
        id: 'm1',
        category: 'Agency',
        final_meaning_statement: 'I can choose the next step.',
        user_selected_meaning: 'I can choose the next step.',
        updated_at: '2026-09-11T12:00:00.000Z',
      })
    ).toEqual({
      id: 'm1',
      category: 'Agency',
      final_meaning_statement: 'I can choose the next step.',
      user_selected_meaning: 'I can choose the next step.',
      updated_at: '2026-09-11T12:00:00.000Z',
    })
  })

  it('ignores invalid API payloads so the map cannot swallow a save', () => {
    expect(meaningFromApi(null)).toBeNull()
    expect(meaningFromApi({})).toBeNull()
    expect(meaningsFromApi([{ id: 'ok', final_meaning_statement: 'x' }, { id: 1 }])).toHaveLength(1)
  })

  it('adds a newly saved meaning to the saved list', () => {
    const next = upsertSavedMeaningList([saved('a', 'First')], saved('b', 'Second'))
    expect(next.map((m) => m.id)).toEqual(['a', 'b'])
    expect(next[1].final_meaning_statement).toBe('Second')
  })

  it('replaces an edited meaning in place', () => {
    const next = upsertSavedMeaningList([saved('a', 'Old')], saved('a', 'Updated'))
    expect(next).toHaveLength(1)
    expect(next[0].final_meaning_statement).toBe('Updated')
  })

  it('moves the saved draft out of the editor and leaves a blank row', () => {
    const rows: MeaningRow[] = [
      {
        clientId: 'draft-1',
        category: 'Values',
        statement: 'This taught me what I value.',
      },
    ]
    const next = rowsAfterSavingMeaning(rows, 'draft-1', {
      clientId: 'draft-2',
      category: 'Self-knowledge',
      statement: '',
    })
    expect(next).toEqual([{ clientId: 'draft-2', category: 'Self-knowledge', statement: '' }])
  })

  it('keeps other unsaved drafts after one meaning is saved', () => {
    const rows: MeaningRow[] = [
      { clientId: 'draft-1', category: 'Values', statement: 'Saved one' },
      { clientId: 'draft-2', category: 'Agency', statement: 'Still drafting' },
    ]
    const next = rowsAfterSavingMeaning(rows, 'draft-1', {
      clientId: 'unused',
      category: 'Values',
      statement: '',
    })
    expect(next).toEqual([{ clientId: 'draft-2', category: 'Agency', statement: 'Still drafting' }])
  })

  it('seeds the editor from the session statement only when nothing is saved yet', () => {
    const empty = initialEditorRows({
      meanings: [],
      sessionMeaningStatement: 'Hold this lesson.',
    })
    expect(empty).toHaveLength(1)
    expect(empty[0].statement).toBe('Hold this lesson.')
    expect(empty[0].id).toBeUndefined()

    const withSaved = initialEditorRows({
      meanings: [saved('a', 'Already saved')],
      sessionMeaningStatement: 'Hold this lesson.',
    })
    expect(withSaved).toHaveLength(1)
    expect(withSaved[0].statement).toBe('')
    expect(withSaved[0].id).toBeUndefined()
  })
})
