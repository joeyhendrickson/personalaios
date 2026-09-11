import { describe, expect, it } from 'vitest'
import {
  isAdvisorUserId,
  pineconeIdPrefixForUser,
  pineconeMatchBelongsToUser,
  requireAdvisorUserId,
} from './user-scope'

const userA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const userB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

describe('Advisor RAG user scope', () => {
  it('accepts only UUID user ids', () => {
    expect(isAdvisorUserId(userA)).toBe(true)
    expect(isAdvisorUserId('')).toBe(false)
    expect(isAdvisorUserId('not-a-user')).toBe(false)
    expect(isAdvisorUserId(userB.slice(0, 8))).toBe(false)
    expect(() => requireAdvisorUserId('')).toThrow(/invalid user scope/)
  })

  it('rejects chunks that belong to a different user', () => {
    expect(
      pineconeMatchBelongsToUser({
        requestedUserId: userA,
        metadataUserId: userB,
        vectorId: `${userB.slice(0, 8)}_deadbeef`,
      })
    ).toBe(false)
  })

  it('rejects chunks missing user_id metadata', () => {
    expect(
      pineconeMatchBelongsToUser({
        requestedUserId: userA,
        metadataUserId: undefined,
        vectorId: `${pineconeIdPrefixForUser(userA)}abcd`,
      })
    ).toBe(false)
  })

  it('rejects a vector id that does not start with this user prefix', () => {
    expect(
      pineconeMatchBelongsToUser({
        requestedUserId: userA,
        metadataUserId: userA,
        vectorId: `${userB.slice(0, 8)}_abcd`,
      })
    ).toBe(false)
  })

  it('accepts a match only when metadata and vector id are this user', () => {
    expect(
      pineconeMatchBelongsToUser({
        requestedUserId: userA,
        metadataUserId: userA,
        vectorId: `${pineconeIdPrefixForUser(userA)}abcd`,
      })
    ).toBe(true)
  })
})
