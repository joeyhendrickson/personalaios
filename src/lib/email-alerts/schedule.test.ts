import { describe, expect, it } from 'vitest'
import { pickDueKinds } from './schedule'
import { defaultSettings } from './settings'
import { normalizePartnerEmails } from './validate'

const settings = { ...defaultSettings('user-1', 'a@b.com'), enabled: true }

describe('pickDueKinds', () => {
  it('sends morning at the configured hour', () => {
    expect(
      pickDueKinds({
        settings,
        hour: 7,
        weekdayIndex: 1,
        alreadySent: [],
        hasNeglected: false,
        weekBehind: false,
      })
    ).toEqual(['morning'])
  })

  it('skips kinds already sent today', () => {
    expect(
      pickDueKinds({
        settings,
        hour: 7,
        weekdayIndex: 1,
        alreadySent: ['morning'],
        hasNeglected: false,
        weekBehind: false,
      })
    ).toEqual([])
  })

  it('sends spark on Wednesday and challenge on weekdays when work is stalling', () => {
    expect(
      pickDueKinds({
        settings,
        hour: 11,
        weekdayIndex: 3,
        alreadySent: [],
        hasNeglected: true,
        weekBehind: false,
      })
    ).toEqual(['spark'])

    expect(
      pickDueKinds({
        settings,
        hour: 15,
        weekdayIndex: 2,
        alreadySent: [],
        hasNeglected: true,
        weekBehind: false,
      })
    ).toEqual(['challenge'])
  })
})

describe('normalizePartnerEmails', () => {
  it('dedupes and caps at 10', () => {
    const emails = Array.from({ length: 12 }, (_, i) => `friend${i}@mail.com`)
    expect(normalizePartnerEmails(emails).error).toMatch(/up to 10/)
    expect(normalizePartnerEmails(['A@Mail.com', 'a@mail.com']).emails).toEqual(['a@mail.com'])
  })
})
