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
  match_score: z.number().min(0).max(100),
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
})

export const updateGenerationSchema = z.object({
  generation_id: z.string().uuid(),
  resume_document: resumeDocumentSchema,
})
