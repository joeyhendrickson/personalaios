import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from './route'

const mocks = vi.hoisted(() => ({
  loadExercise: vi.fn(),
  collectContext: vi.fn(),
  analyze: vi.fn(),
  save: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: 'owner' } },
        error: null,
      }),
    },
  }),
}))
vi.mock('@/lib/revenue-streamer/analyze', () => ({
  analyzeRevenueStream: mocks.analyze,
  writeAnalyzeCache: vi.fn(),
}))
vi.mock('@/lib/revenue-streamer/context', () => ({
  collectRevenueStreamerContext: mocks.collectContext,
}))
vi.mock('@/lib/revenue-streamer/persist', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/revenue-streamer/persist')>()),
  loadExercise: mocks.loadExercise,
  saveExercise: mocks.save,
}))

const sessionId = 'c0d03db1-29d5-47fa-8a8b-8382d8e1eaf2'
const request = (revision: number) =>
  new Request('https://example.test/api/modules/revenue-streamer/analyze', {
    method: 'POST',
    body: JSON.stringify({
      sessionId,
      expectedRevision: revision,
      streamText: 'A paid design workshop for local businesses.',
    }),
  })

describe('analysis access checks', () => {
  beforeEach(() => vi.resetAllMocks())

  it('does not collect context or call the model for missing or inaccessible sessions', async () => {
    mocks.loadExercise.mockResolvedValue(null)
    const response = await POST(request(1))
    expect(response.status).toBe(404)
    expect(mocks.loadExercise).toHaveBeenCalledWith(expect.anything(), 'owner', sessionId)
    expect(mocks.collectContext).not.toHaveBeenCalled()
    expect(mocks.analyze).not.toHaveBeenCalled()
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it('rejects a stale client revision before collecting context or spending tokens', async () => {
    mocks.loadExercise.mockResolvedValue({ session: { revision: 2 }, streams: [] })
    const response = await POST(request(1))
    expect(response.status).toBe(409)
    expect(mocks.collectContext).not.toHaveBeenCalled()
    expect(mocks.analyze).not.toHaveBeenCalled()
  })
})
