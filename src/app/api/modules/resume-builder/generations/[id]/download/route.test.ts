import { unzipSync } from 'fflate'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createClient } from '@/lib/supabase/server'
import { extractPdfText } from '@/lib/resume-builder/extract-pdf'
import type { ResumeDocument } from '@/lib/resume-builder/types'
import { GET, POST } from './route'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))

const generationId = 'c0c78e34-0c68-4f66-9c70-8150311203ef'
const stored: ResumeDocument = {
  contact: { name: 'Jane Doe', linkedin: 'linkedin.com/in/jane' },
  headline: 'Engineer',
  summary: 'Builds automation.',
  key_highlights: ['Original highlight'],
  skills: ['SQL'],
  experience: [
    { title: 'Engineer', company: 'Acme', bullets: ['Stale saved bullet', 'Removed saved bullet'] },
  ],
  education: [],
  certifications: ['Certification'],
  extra_sections: [{ title: 'Projects', bullets: ['Original project bullet'] }],
}

function documentXml(bytes: ArrayBuffer) {
  return new TextDecoder().decode(unzipSync(new Uint8Array(bytes))['word/document.xml'])
}

function mockUser(userId?: string) {
  const filters: Record<string, string> = {}
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn((name: string, value: string) => {
      filters[name] = value
      return query
    }),
    maybeSingle: vi.fn(async () => ({
      data:
        filters.user_id === 'owner' && filters.id === generationId
          ? { resume_document: stored, target_role: 'Engineer' }
          : null,
      error: null,
    })),
  }
  const client = {
    auth: { getUser: vi.fn(async () => ({ data: { user: userId ? { id: userId } : null } })) },
    from: vi.fn(() => query),
  }
  vi.mocked(createClient).mockResolvedValue(
    client as unknown as Awaited<ReturnType<typeof createClient>>
  )
  return client
}

function call(method: 'GET' | 'POST', format: string, body?: unknown) {
  const context = { params: Promise.resolve({ id: generationId }) }
  const url = `http://localhost/api/modules/resume-builder/generations/${generationId}/download?format=${format}`
  return method === 'POST'
    ? POST(new Request(url, { method, body: JSON.stringify(body) }), context)
    : GET(new Request(url), context)
}

afterEach(() => vi.clearAllMocks())

describe('authenticated resume export', () => {
  it.each(['pdf', 'docx'])(
    'exports the submitted review, not the saved version (%s)',
    async (format) => {
      mockUser('owner')
      const resume_document = structuredClone(stored)
      resume_document.experience[0].bullets = [
        'Edited bullet & reviewed outcome',
        'Added second bullet',
      ]
      resume_document.key_highlights = ['Updated highlight']
      resume_document.extra_sections![0].bullets = ['Reviewed project']
      const response = await call('POST', format, {
        resume_document,
        experience_evidence: [{ excerpt: 'private source evidence' }],
      })
      expect(response.status).toBe(200)
      expect(response.headers.get('content-disposition')).toBe(
        `attachment; filename="jane-doe.${format}"`
      )
      expect(response.headers.get('cache-control')).toBe('private, no-store')
      const bytes = await response.arrayBuffer()
      const text =
        format === 'pdf'
          ? await extractPdfText(new Uint8Array(bytes))
          : documentXml(bytes).replaceAll('&amp;', '&')
      expect(text).toContain('Edited bullet & reviewed outcome')
      expect(text).toContain('Added second bullet')
      expect(text).toContain('Updated highlight')
      expect(text).toContain('Reviewed project')
      expect(text).toContain('linkedin.com/in/jane')
      expect(text).not.toContain('Stale saved bullet')
      expect(text).not.toContain('Removed saved bullet')
      expect(text).not.toContain('private source evidence')
    }
  )

  it.each(['pdf', 'docx'])(
    'keeps the existing saved-resume download usable (%s)',
    async (format) => {
      mockUser('owner')
      const response = await call('GET', format)
      expect(response.status).toBe(200)
      const bytes = await response.arrayBuffer()
      const text =
        format === 'pdf' ? await extractPdfText(new Uint8Array(bytes)) : documentXml(bytes)
      expect(text).toContain('Stale saved bullet')
    }
  )

  it('requires authentication and scopes both methods to the generation owner', async () => {
    const anonymous = mockUser()
    expect((await call('POST', 'pdf', { resume_document: stored })).status).toBe(401)
    expect((await call('GET', 'docx')).status).toBe(401)
    expect(anonymous.from).not.toHaveBeenCalled()
    mockUser('different-user')
    expect((await call('POST', 'pdf', { resume_document: stored })).status).toBe(404)
    expect((await call('GET', 'docx')).status).toBe(404)
  })

  it('does not silently fall back to saved text for an invalid review body', async () => {
    mockUser('owner')
    expect((await call('POST', 'pdf', { resume_document: {} })).status).toBe(400)
    const invalid = { ...stored, summary: 'Invalid \u0000 character' }
    expect((await call('POST', 'docx', { resume_document: invalid })).status).toBe(400)
  })

  it('keeps multiline Unicode edits intact in Word and reports unsupported PDF characters', async () => {
    mockUser('owner')
    const resume_document = structuredClone(stored)
    resume_document.experience[0].bullets = ['Built  API\nShipped in 東京']
    const word = await call('POST', 'docx', { resume_document })
    expect(word.status).toBe(200)
    const xml = documentXml(await word.arrayBuffer())
    expect(xml).toContain('Built  API')
    expect(xml).toMatch(/Built  API.*<w:br\/>.*Shipped in 東京/u)
    const pdf = await call('POST', 'pdf', { resume_document })
    expect(pdf.status).toBe(422)
    expect((await pdf.json()).error).toContain('Download Word to keep the exact text')
  })
})
