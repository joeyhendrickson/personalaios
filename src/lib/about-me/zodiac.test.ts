import { describe, expect, it } from 'vitest'
import { detectZodiacFromDocuments, describeZodiac, zodiacSignFromMonthDay } from './zodiac'

describe('zodiacSignFromMonthDay', () => {
  it('maps common tropical sun-sign boundaries', () => {
    expect(zodiacSignFromMonthDay(1, 12)).toBe('capricorn')
    expect(zodiacSignFromMonthDay(3, 21)).toBe('aries')
    expect(zodiacSignFromMonthDay(9, 11)).toBe('virgo')
    expect(zodiacSignFromMonthDay(12, 25)).toBe('capricorn')
  })
})

describe('detectZodiacFromDocuments', () => {
  it('derives a sign from a birthdate phrase', () => {
    const result = detectZodiacFromDocuments([
      {
        title: 'Bio',
        file_name: 'bio.txt',
        content_text: 'I was born on January 12, 1990 in Ohio and later moved west.',
      },
    ])
    expect(result.sign).toBe('capricorn')
    expect(result.source).toBe('birthdate')
    expect(result.displayName).toBe('Capricorn')
    expect(describeZodiac(result)).toContain('Capricorn')
  })

  it('reads an explicit sign mention', () => {
    const result = detectZodiacFromDocuments([
      {
        file_name: 'journal.md',
        content_text:
          "People ask about astrology sometimes. I'm a Scorpio and I keep a lot private.",
      },
    ])
    expect(result.sign).toBe('scorpio')
    expect(result.source).toBe('explicit_mention')
  })

  it('does not treat a disease mention of cancer as a sign', () => {
    const result = detectZodiacFromDocuments([
      {
        file_name: 'history.txt',
        content_text: 'My uncle survived cancer last year and I helped with appointments.',
      },
    ])
    expect(result.sign).toBeNull()
    expect(result.source).toBe('none')
  })

  it('flags conflicting clues instead of picking a sign', () => {
    const result = detectZodiacFromDocuments([
      {
        file_name: 'notes.txt',
        content_text: 'I was born on March 25, 1988. My sun sign is Pisces according to one site.',
      },
    ])
    expect(result.source).toBe('conflict')
    expect(result.sign).toBeNull()
  })
})
