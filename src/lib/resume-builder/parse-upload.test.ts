import { describe, expect, it } from 'vitest'
import {
  isResumeUploadFileName,
  parseResumeUploadFromFile,
  parseResumeUploadPasted,
} from './parse-upload'

describe('isResumeUploadFileName', () => {
  it('accepts common resume formats', () => {
    expect(isResumeUploadFileName('resume.pdf')).toBe(true)
    expect(isResumeUploadFileName('resume.txt')).toBe(true)
    expect(isResumeUploadFileName('resume.docx')).toBe(true)
  })
})

describe('parseResumeUploadPasted', () => {
  it('returns trimmed pasted content', () => {
    expect(parseResumeUploadPasted('  hello world  ')).toBe('hello world')
  })
})

describe('parseResumeUploadFromFile', () => {
  it('returns trimmed text for plain uploads', async () => {
    const bytes = new TextEncoder().encode(
      'Jane Doe\nProduct Manager with ten years of experience across SaaS and fintech platforms.'
    )
    const text = await parseResumeUploadFromFile('resume.txt', bytes, async () => '')
    expect(text).toContain('Jane Doe')
  })
})
