import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createClient } from '@/lib/supabase/server'
import { generateTailoredResume } from '@/lib/resume-builder/generate'
import { findCachedGeneration, insertGeneration, listSources } from '@/lib/resume-builder/persist'
import type { ResumeBuilderGeneration, ResumeBuilderSource } from '@/lib/resume-builder/types'
import { POST } from './route'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/resume-builder/generate', () => ({ generateTailoredResume: vi.fn() }))
vi.mock('@/lib/resume-builder/persist', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/resume-builder/persist')>()),
  findCachedGeneration: vi.fn(),
  insertGeneration: vi.fn(),
  listSources: vi.fn(),
}))

const source: ResumeBuilderSource = {
  id: '43180639-2bf3-4f4f-9f35-1c9a8b81bf4e',
  user_id: 'owner',
  title: 'Source',
  file_name: 'source.pdf',
  content_text: 'Source text',
  word_count: 2,
  sort_order: 0,
  created_at: '',
  updated_at: '',
}
const job = {
  target_role: 'Engineer',
  job_description:
    'Build workflows and coordinate releases with partner teams. Support shared on-call rotations.',
  source_ids: [source.id],
}
const generation: ResumeBuilderGeneration = {
  id: 'saved',
  user_id: source.user_id,
  target_role: job.target_role,
  company_name: '',
  job_description: job.job_description,
  source_ids: job.source_ids,
  resume_document: {
    contact: { name: 'Jane Doe' },
    headline: '',
    summary: '',
    key_highlights: [],
    skills: [],
    experience: [],
    education: [],
  },
  strategy: {
    ats_keywords: [],
    keywords_woven: [],
    interview_hooks: [],
    recruiter_notes: [],
    gaps_to_address: [],
    application_tips: [],
  },
  experience_evidence: [],
  created_at: '',
  updated_at: '',
}

function request(body: unknown) {
  return POST(
    new Request('http://localhost/api/modules/resume-builder/generate', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(createClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: { id: 'owner' } } }) },
  } as unknown as Awaited<ReturnType<typeof createClient>>)
  vi.mocked(listSources).mockResolvedValue([source])
})

describe('resume generation reuse', () => {
  it('returns the owned cached generation without calling the model', async () => {
    vi.mocked(findCachedGeneration).mockResolvedValue(generation)
    const response = await request(job)
    expect(await response.json()).toEqual({ generation, fromCache: true })
    expect(findCachedGeneration).toHaveBeenCalledWith(
      expect.anything(),
      'owner',
      expect.any(String),
      [source]
    )
    expect(generateTailoredResume).not.toHaveBeenCalled()
    expect(insertGeneration).not.toHaveBeenCalled()
  })

  it('bypasses the cache when asked and persists the new result', async () => {
    vi.mocked(generateTailoredResume).mockResolvedValue({
      resume_document: generation.resume_document,
      strategy: generation.strategy,
      evidenceAnchors: [],
    })
    vi.mocked(insertGeneration).mockResolvedValue(generation)
    const response = await request({ ...job, forceRefresh: true })
    expect(await response.json()).toEqual({ generation, fromCache: false })
    expect(findCachedGeneration).not.toHaveBeenCalled()
    expect(generateTailoredResume).toHaveBeenCalledExactlyOnceWith({
      userId: 'owner',
      target_role: job.target_role,
      company_name: '',
      job_description: job.job_description,
      sources: [source],
    })
    expect(insertGeneration).toHaveBeenCalledOnce()
  })

  it('rejects a mixed list of owned and unavailable sources before model work', async () => {
    const response = await request({
      ...job,
      source_ids: [source.id, '33f457ad-96c1-4ad0-9da2-e455e9653361'],
    })
    expect(response.status).toBe(400)
    expect(findCachedGeneration).not.toHaveBeenCalled()
    expect(generateTailoredResume).not.toHaveBeenCalled()
  })

  it('does not save or cache a blank resume on model failure', async () => {
    vi.mocked(generateTailoredResume).mockResolvedValue(null)
    const response = await request(job)
    expect(response.status).toBe(503)
    expect(insertGeneration).not.toHaveBeenCalled()
  })
})
