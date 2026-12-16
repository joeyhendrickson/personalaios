import { describe, expect, it, vi } from 'vitest'
import { loadCashFlowLedger } from './load-cash-flow-ledger'

const range = { start: '2026-11-30', end: '2026-12-13' }

describe('loadCashFlowLedger', () => {
  it('walks raw offsets even if exclusions leave an empty page and deduplicates IDs', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          transactions: [{ id: 'a' }],
          pagination: { has_more: true, next_offset: 150 },
        })
      )
      .mockResolvedValueOnce(
        Response.json({ transactions: [], pagination: { has_more: true, next_offset: 300 } })
      )
      .mockResolvedValueOnce(
        Response.json({ transactions: [{ id: 'a' }, { id: 'b' }], pagination: { has_more: false } })
      )
    const signal = new AbortController().signal
    await expect(loadCashFlowLedger(range, signal, request)).resolves.toEqual([
      { id: 'a' },
      { id: 'b' },
    ])
    const queries = request.mock.calls.map(
      ([url]) => new URL(String(url), 'https://test.local').searchParams
    )
    expect(queries.map((params) => params.get('offset'))).toEqual(['0', '150', '300'])
    expect(queries[0].get('cash_flow')).toBe('1')
    expect(queries[0].get('start_date')).toBe(range.start)
    expect(queries[0].get('end_date')).toBe(range.end)
    expect(request.mock.calls[0][1]?.signal).toBe(signal)
  })

  it('rejects partial results on either a failed or non-advancing page', async () => {
    const firstPage = () =>
      Response.json({
        transactions: [{ id: 'a' }],
        pagination: { has_more: true, next_offset: 150 },
      })
    const failed = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(firstPage())
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
    await expect(loadCashFlowLedger(range, undefined, failed)).rejects.toThrow(
      'could not be loaded'
    )
    const stalled = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(firstPage())
      .mockResolvedValueOnce(firstPage())
    await expect(loadCashFlowLedger(range, undefined, stalled)).rejects.toThrow('pagination')
  })
})
