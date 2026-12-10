import { describe, expect, it } from 'vitest'
import { isMissingRsTable } from './persist'

describe('isMissingRsTable', () => {
  it('detects missing relation errors', () => {
    expect(isMissingRsTable(new Error('relation "revenue_streamer_sessions" does not exist'))).toBe(
      true
    )
    expect(
      isMissingRsTable(
        new Error("Could not find the table 'public.revenue_streamer_streams' in the schema cache")
      )
    ).toBe(true)
  })

  it('does not treat FK violations as missing tables', () => {
    expect(
      isMissingRsTable(
        new Error(
          'insert or update on table "revenue_streamer_sessions" violates foreign key constraint "revenue_streamer_sessions_recommended_stream_fk"'
        )
      )
    ).toBe(false)
  })
})
