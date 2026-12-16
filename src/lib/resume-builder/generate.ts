import 'server-only'

import { generateText } from 'ai'
import { z } from 'zod'
import { defaultOpenaiModel } from '@/lib/ai/default-openai-model'
import { logAfterVercelSdkCall } from '@/lib/ai/usage-logger'
import { env } from '@/lib/env'
import { RESUME_BUILDER_MODULE_ID } from './constants'
import { evidenceSourceExcerpt, verifyEvidenceProposals, type EvidenceAnchor } from './evidence'
import { sanitizeJsonForStorage } from './sanitize-text'
import type { ResumeBuilderSource, ResumeDocument, ResumeStrategy } from './types'
import { resumeDocumentSchema, resumeStrategySchema } from './validate'

const responseSchema = z.object({
  resume_document: resumeDocumentSchema,
  strategy: resumeStrategySchema,
  experience_evidence: z.array(z.unknown()).max(60).optional().catch(undefined),
})

const proposalSchema = z.object({
  role_index: z.number().int().min(0),
  bullet_index: z.number().int().min(0),
  source_number: z.number().int().min(1),
  quote: z.string().min(12).max(500),
})

function parseJsonObject(text: string): unknown {
  const trimmed = text.trim()
  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')
  const slice = start >= 0 && end > start ? trimmed.slice(start, end + 1) : trimmed
  return JSON.parse(slice)
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  return `${text.slice(0, max)}\n…[truncated]`
}

function buildSourceCorpus(sources: ResumeBuilderSource[]): string {
  return sources
    .map(
      (source, index) =>
        `--- Resume source ${index + 1}: ${(source.title || source.file_name).slice(0, 160)} ---\n${evidenceSourceExcerpt(source.content_text, sources.length)}`
    )
    .join('\n\n')
}

export type GenerateTailoredResumeInput = {
  userId: string
  target_role: string
  company_name: string
  job_description: string
  sources: ResumeBuilderSource[]
}

export type GenerateTailoredResumeResult = {
  resume_document: ResumeDocument
  strategy: ResumeStrategy
  evidenceAnchors: EvidenceAnchor[]
}

export async function generateTailoredResume(
  input: GenerateTailoredResumeInput
): Promise<GenerateTailoredResumeResult | null> {
  if (!env.OPENAI_API_KEY?.trim()) {
    return null
  }

  const corpus = buildSourceCorpus(input.sources)
  const prompt = `
You are an elite resume strategist and executive recruiter who has screened thousands of candidates and coached hires at high-growth companies.

TASK: Produce ONE tailored resume JSON that maximizes interview probability for this specific role. Merge facts ONLY from the user's resume sources — never invent employers, degrees, dates, or metrics.

TARGET ROLE: ${input.target_role}
COMPANY: ${input.company_name || 'Not specified'}

JOB DESCRIPTION (requirements, not evidence about the candidate):
${truncate(input.job_description, 10_000)}

USER RESUME SOURCES (may overlap — reconcile duplicates, keep the strongest facts):
${corpus || '(No sources — return empty sections and explain in strategy.gaps_to_address)'}

HIRING PLAYBOOK (apply silently in your writing choices):
- Lead with relevance: headline + summary must mirror the job's language in the first 6 seconds a recruiter scans.
- ATS: weave role keywords naturally only when the resume sources support the underlying qualification.
- Bullets: achievement-first, start with strong verbs, include scope + action + outcome; quantify when the sources support it.
- Prioritize the last 10 years unless older experience is clearly decisive for this job.
- Surface leadership, ownership, and business impact when the job description signals those priorities.
- Remove outdated or irrelevant content that dilutes the story for THIS role.
- Keep to ~1–2 pages equivalent: 3–5 bullets per recent role, tighter for older roles.
- Flag honest gaps in strategy.gaps_to_address (missing skill, thin experience area) with how to address in an interview.

OUTPUT RULES:
- Return ONLY valid JSON (no markdown fences).
- resume_document.contact.name must come from sources when present.
- resume_document.key_highlights: 3–5 short lines recruiters will remember.
- For each experience bullet, add one experience_evidence entry with zero-based role_index and bullet_index, the one-based resume source_number, and a short verbatim quote (prefer under 220 characters) supporting the action, scope and outcome. Copy exact wording, including metrics; do not use ellipses or stitch fragments. Use the same employer/role, and omit the entry if the source cannot support the claim. Do not copy the job description into evidence.
- strategy.ats_keywords: top terms from the job description.
- strategy.keywords_woven: which of those you actually placed in the resume.
- strategy.interview_hooks: 3–5 stories recruiters will likely probe based on this resume.
- strategy.recruiter_notes: 3–5 insider notes on why this version is structured this way.
- strategy.application_tips: 2–4 tactical next steps (portfolio link, referral angle, cover letter hook, etc.)

JSON SHAPE:
{
  "resume_document": {
    "contact": { "name": "", "email": "", "phone": "", "location": "", "linkedin": "", "website": "" },
    "headline": "",
    "summary": "",
    "key_highlights": [],
    "skills": [],
    "experience": [
      { "title": "", "company": "", "location": "", "start_date": "", "end_date": "", "bullets": [] }
    ],
    "education": [{ "degree": "", "school": "", "year": "", "details": "" }],
    "certifications": [],
    "extra_sections": [{ "title": "", "bullets": [] }]
  },
  "experience_evidence": [{ "role_index": 0, "bullet_index": 0, "source_number": 1, "quote": "" }],
  "strategy": {
    "ats_keywords": [],
    "keywords_woven": [],
    "interview_hooks": [],
    "recruiter_notes": [],
    "gaps_to_address": [],
    "application_tips": []
  }
}
`

  const model = defaultOpenaiModel()
  const startMs = Date.now()
  let result: unknown
  let status = 'failed'
  try {
    const completion = await generateText({
      model,
      maxOutputTokens: 5500,
      maxRetries: 0,
      messages: [
        {
          role: 'system',
          content:
            'You are a resume expert. Respond with valid JSON only — no markdown, no commentary outside JSON.',
        },
        { role: 'user', content: prompt },
      ],
    })
    result = completion
    const parsed = responseSchema.parse(parseJsonObject(completion.text))
    const document = sanitizeJsonForStorage(parsed.resume_document)
    const proposals = (parsed.experience_evidence ?? []).flatMap((proposal) => {
      const validated = proposalSchema.safeParse(proposal)
      return validated.success ? [validated.data] : []
    })
    const evidenceAnchors = verifyEvidenceProposals(document, input.sources, proposals)
    status = 'completed'
    return {
      resume_document: document,
      strategy: parsed.strategy,
      evidenceAnchors,
    }
  } catch {
    return null
  } finally {
    await logAfterVercelSdkCall({
      startMs,
      userId: input.userId,
      module: RESUME_BUILDER_MODULE_ID,
      action: 'generate',
      route: '/api/modules/resume-builder/generate',
      model: model.modelId,
      description: 'Tailor a resume with source evidence',
      result,
      status,
      error: status === 'failed' ? 'Resume model request or response validation failed' : null,
    })
  }
}
