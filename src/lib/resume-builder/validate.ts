import { z } from 'zod'
import { MAX_JOB_DESCRIPTION_CHARS } from './constants'

export const resumeContactSchema = z.object({
  name: z.string(),
  email: z.string().optional(),
  phone: z.string().optional(),
  location: z.string().optional(),
  linkedin: z.string().optional(),
  website: z.string().optional(),
})

export const resumeDocumentSchema = z.object({
  contact: resumeContactSchema,
  headline: z.string(),
  summary: z.string(),
  key_highlights: z.array(z.string()),
  skills: z.array(z.string()),
  experience: z.array(
    z.object({
      title: z.string(),
      company: z.string(),
      location: z.string().optional(),
      start_date: z.string().optional(),
      end_date: z.string().optional(),
      bullets: z.array(z.string()),
    })
  ),
  education: z.array(
    z.object({
      degree: z.string(),
      school: z.string(),
      year: z.string().optional(),
      details: z.string().optional(),
    })
  ),
  certifications: z.array(z.string()).optional(),
  extra_sections: z
    .array(
      z.object({
        title: z.string(),
        bullets: z.array(z.string()),
      })
    )
    .optional(),
})

export const resumeStrategySchema = z.object({
  ats_keywords: z.array(z.string()),
  keywords_woven: z.array(z.string()),
  interview_hooks: z.array(z.string()),
  recruiter_notes: z.array(z.string()),
  gaps_to_address: z.array(z.string()),
  application_tips: z.array(z.string()),
})

export const generateResumeSchema = z.object({
  target_role: z.string().trim().min(2).max(200),
  company_name: z.string().trim().max(200).optional().default(''),
  job_description: z.string().trim().min(80).max(MAX_JOB_DESCRIPTION_CHARS),
  source_ids: z.array(z.string().uuid()).max(10).optional(),
  forceRefresh: z.boolean().optional().default(false),
})

export const updateGenerationSchema = z.object({
  generation_id: z.string().uuid(),
  resume_document: reviewedResumeDocumentSchema(),
  updated_at: z.iso.datetime({ offset: true }).optional(),
})

// Keep reviewed text intact. Reject invalid XML characters instead of silently stripping them.
function reviewedResumeDocumentSchema() {
  const validCharacters = /^[\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]*$/u
  const checkText = (value: unknown): boolean => {
    if (typeof value === 'string') return validCharacters.test(value)
    if (Array.isArray(value)) return value.every(checkText)
    if (value && typeof value === 'object') return Object.values(value).every(checkText)
    return true
  }
  return resumeDocumentSchema.refine(checkText, 'Resume contains invalid document characters')
}

export const reviewedResumeSchema = reviewedResumeDocumentSchema()
