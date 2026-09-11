import { MEANING_CATEGORIES } from './meaning-categories'

export type SavedMeaning = {
  id: string
  category: string | null
  final_meaning_statement: string | null
  user_selected_meaning: string | null
  updated_at: string
}

export type MeaningRow = {
  clientId: string
  id?: string
  category: string
  statement: string
  updatedAt?: string
}

export function newMeaningRow(partial?: Partial<MeaningRow>): MeaningRow {
  return {
    clientId: partial?.clientId || partial?.id || `new-${crypto.randomUUID()}`,
    id: partial?.id,
    category: partial?.category || MEANING_CATEGORIES[0],
    statement: partial?.statement || '',
    updatedAt: partial?.updatedAt,
  }
}

export function rowFromSavedMeaning(m: SavedMeaning): MeaningRow {
  return newMeaningRow({
    id: m.id,
    category: m.category || MEANING_CATEGORIES[0],
    statement: m.final_meaning_statement || m.user_selected_meaning || '',
    updatedAt: m.updated_at,
  })
}

export function meaningFromApi(raw: unknown): SavedMeaning | null {
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Record<string, unknown>
  if (typeof m.id !== 'string' || !m.id.trim()) return null
  return {
    id: m.id,
    category: typeof m.category === 'string' ? m.category : null,
    final_meaning_statement:
      typeof m.final_meaning_statement === 'string' ? m.final_meaning_statement : null,
    user_selected_meaning:
      typeof m.user_selected_meaning === 'string' ? m.user_selected_meaning : null,
    updated_at: typeof m.updated_at === 'string' ? m.updated_at : new Date().toISOString(),
  }
}

export function meaningsFromApi(raw: unknown): SavedMeaning[] {
  if (!Array.isArray(raw)) return []
  return raw.map(meaningFromApi).filter((m): m is SavedMeaning => m !== null)
}

export function upsertSavedMeaningList(
  list: SavedMeaning[],
  incoming: SavedMeaning
): SavedMeaning[] {
  const idx = list.findIndex((m) => m.id === incoming.id)
  if (idx === -1) return [...list, incoming]
  const next = [...list]
  next[idx] = incoming
  return next
}

/** After a save, move that item out of the editor and keep a blank draft. */
export function rowsAfterSavingMeaning(
  rows: MeaningRow[],
  savedClientId: string,
  blankRow: MeaningRow
): MeaningRow[] {
  const remainingDrafts = rows.filter((r) => r.clientId !== savedClientId && !r.id)
  return remainingDrafts.length > 0 ? remainingDrafts : [blankRow]
}

export function initialEditorRows(args: {
  meanings: SavedMeaning[]
  sessionMeaningStatement: string | null
}): MeaningRow[] {
  const prefill = args.meanings.length === 0 ? args.sessionMeaningStatement?.trim() || '' : ''
  return [newMeaningRow({ statement: prefill })]
}
