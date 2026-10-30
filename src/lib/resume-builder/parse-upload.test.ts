import { describe, expect, it } from 'vitest'
import { isResumeUploadFileName, parseResumeUpload } from './parse-upload'

describe('isResumeUploadFileName', () => {
  it('accepts common resume formats', () => {
    expect(isResumeUploadFileName('resume.pdf')).toBe(true)
    expect(isResumeUploadFileName('resume.txt')).toBe(true)
    expect(isResumeUploadFileName('resume.docx')).toBe(true)
  })
})

describe('parseResumeUpload', () => {
  it('returns trimmed text for plain uploads', () => {
    const text = 'Jane Doe\nProduct Manager with ten years of experience across SaaS and fintech.'
    expect(parseResumeUpload('resume.txt', text)).toContain('Jane Doe')
  })
})
