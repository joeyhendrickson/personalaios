import { describe, expect, it } from 'vitest'
import { inferAboutMeSourceType } from './parse'

describe('inferAboutMeSourceType', () => {
  it('honors an explicit source override', () => {
    expect(inferAboutMeSourceType('notes.txt', 'resume')).toBe('resume')
  })

  it('detects facebook export files', () => {
    expect(inferAboutMeSourceType('facebook_posts.json')).toBe('facebook')
  })

  it('detects resumes and personal writing', () => {
    expect(inferAboutMeSourceType('Joey_Hendrickson_Resume.pdf.txt')).toBe('resume')
    expect(inferAboutMeSourceType('journal-2024.md')).toBe('writing')
  })
})
