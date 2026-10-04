import { describe, expect, it } from 'vitest'
import { googleCalendarScopeAllowsRead, isInsufficientCalendarScopeError } from './google-scopes'

describe('google calendar scopes', () => {
  it('does not treat calendar.events as enough to list the week', () => {
    expect(
      googleCalendarScopeAllowsRead('openid https://www.googleapis.com/auth/calendar.events')
    ).toBe(false)
  })

  it('treats calendar.readonly as readable', () => {
    expect(googleCalendarScopeAllowsRead('https://www.googleapis.com/auth/calendar.readonly')).toBe(
      true
    )
  })

  it('rejects email-only tokens', () => {
    expect(
      googleCalendarScopeAllowsRead('openid https://www.googleapis.com/auth/userinfo.email')
    ).toBe(false)
    expect(googleCalendarScopeAllowsRead(null)).toBe(false)
  })

  it('detects the Google insufficient-scope error', () => {
    expect(
      isInsufficientCalendarScopeError('Request had insufficient authentication scopes.')
    ).toBe(true)
    expect(isInsufficientCalendarScopeError('Not found')).toBe(false)
  })
})
