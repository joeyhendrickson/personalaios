import { describe, expect, it } from 'vitest'
import { sanitizeResumeStorageText } from './sanitize-text'

describe('sanitizeResumeStorageText', () => {
  it('neutralizes invalid backslash-u sequences from PDF text', () => {
    const raw = String.raw`Experienced with \undergraduate research and \url friendly tools`
    const sanitized = sanitizeResumeStorageText(raw)
    expect(sanitized).not.toMatch(/\\u/)
    expect(sanitized).toContain('undergraduate')
  })

  it('preserves valid content and line breaks', () => {
    const raw = 'Jane Doe\nProduct Manager'
    expect(sanitizeResumeStorageText(raw)).toBe('Jane Doe\nProduct Manager')
  })
})
