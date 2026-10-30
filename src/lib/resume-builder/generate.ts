import 'server-only'

import { generateText } from 'ai'
import { z } from 'zod'
import { defaultOpenaiModel } from '@/lib/ai/default-openai-model'
import { env } from '@/lib/env'
import type { ResumeBuilderSource, ResumeDocument, ResumeStrategy } from './types'
import { resumeDocumentSchema, resumeStrategySchema } from './validate'

const responseSchema = z.object({
  resume_document: resumeDocumentSchema,
  strategy: resumeStrategySchema,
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
        `--- Resume source ${index + 1}: ${source.title || source.file_name} ---\n${truncate(source.content_text, 12_000)}`
    )
    .join('\n\n')
}

export type GenerateTailoredResumeInput = {
  target_role: string
  company_name: string
  job_description: string
  sources: ResumeBuilderSource[]
}

export type GenerateTailoredResumeResult = {
  resume_document: ResumeDocument
  strategy: ResumeStrategy
  used_fallback: boolean
}

function emptyDocument(name = ''): ResumeDocument {
  return {
    contact: { name },
    headline: '',
    summary: '',
    key_highlights: [],
    skills: [],
    experience: [],
    education: [],
  }
}

function fallbackStrategy(): ResumeStrategy {
  return {
    match_score: 0,
    ats_keywords: [],
    keywords_woven: [],
    interview_hooks: [],
    recruiter_notes: [
      'AI generation was unavailable. Review your sources and job description, then try again.',
    ],
    gaps_to_address: [],
    application_tips: [],
  }
}

export async function generateTailoredResume(
  input: GenerateTailoredResumeInput
): Promise<GenerateTailoredResumeResult> {
  if (!env.OPENAI_API_KEY?.trim()) {
    return {
      resume_document: emptyDocument(),
      strategy: fallbackStrategy(),
      used_fallback: true,
    }
  }

  const corpus = buildSourceCorpus(input.sources)
  const prompt = `
You are an elite resume strategist and executive recruiter who has screened thousands of candidates and coached hires at high-growth companies.

TASK: Produce ONE tailored resume JSON that maximizes interview probability for this specific role. Merge facts ONLY from the user's resume sources — never invent employers, degrees, dates, or metrics.

TARGET ROLE: ${input.target_role}
COMPANY: ${input.company_name || 'Not specified'}

JOB DESCRIPTION:
${truncate(input.job_description, 14_000)}

USER RESUME SOURCES (may overlap — reconcile duplicates, keep the strongest facts):
${corpus || '(No sources — return empty sections and explain in strategy.gaps_to_address)'}

HIRING PLAYBOOK (apply silently in your writing choices):
- Lead with relevance: headline + summary must mirror the job's language in the first 6 seconds a recruiter scans.
- ATS: weave exact role keywords and tools from the job description naturally (no keyword stuffing blocks).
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
- strategy.match_score: 0–100 realistic fit estimate for this job based on sources vs description.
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
  "strategy": {
    "match_score": 0,
    "ats_keywords": [],
    "keywords_woven": [],
    "interview_hooks": [],
    "recruiter_notes": [],
    "gaps_to_address": [],
    "application_tips": []
  }
}
`

  try {
    const result = await generateText({
      model: defaultOpenaiModel(),
      messages: [
        {
          role: 'system',
          content:
            'You are a resume expert. Respond with valid JSON only — no markdown, no commentary outside JSON.',
        },
        { role: 'user', content: prompt },
      ],
    })

    const parsed = responseSchema.parse(parseJsonObject(result.text))
    return {
      resume_document: parsed.resume_document,
      strategy: parsed.strategy,
      used_fallback: false,
    }
  } catch (error) {
    console.error('[resume-builder/generate]', error)
    return {
      resume_document: emptyDocument(),
      strategy: {
        ...fallbackStrategy(),
        recruiter_notes: [
          'Generation failed to parse. Try again with clearer resume sources or a shorter job description.',
        ],
      },
      used_fallback: true,
    }
  }
}
