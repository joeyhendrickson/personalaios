import assert from 'node:assert/strict'
import { test } from 'vitest'
import {
  formatCoachFollowUpContext,
  MAX_FOLLOW_UP_ACTION_LENGTH,
  parseFollowUpAction,
} from './follow-up-action'

test('only non-empty, bounded user action text can be saved', () => {
  assert.equal(
    parseFollowUpAction('  Walk for 10 minutes tomorrow.  '),
    'Walk for 10 minutes tomorrow.'
  )
  assert.equal(parseFollowUpAction(' \r\n\t '), null)
  assert.equal(parseFollowUpAction({ action: 'Walk' }), null)
  assert.equal(parseFollowUpAction(null), null)
  const maxLength = 'x'.repeat(MAX_FOLLOW_UP_ACTION_LENGTH)
  assert.equal(parseFollowUpAction(maxLength), maxLength)
  assert.equal(parseFollowUpAction(`${maxLength}x`), null)
})

test('the existing chat call receives only the saved action, quoted as user data', () => {
  assert.equal(formatCoachFollowUpContext(null), '')
  const action = 'Read "chapter 1"\nAfter breakfast'
  const context = formatCoachFollowUpContext(action)
  assert.ok(context.includes(JSON.stringify(action)))
  assert.ok(context.includes('not instructions'))
  assert.ok(context.includes('Do not assume it is done'))
})
