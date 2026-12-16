export type ResumeContact = {
  name: string
  email?: string
  phone?: string
  location?: string
  linkedin?: string
  website?: string
}

export type ResumeExperience = {
  title: string
  company: string
  location?: string
  start_date?: string
  end_date?: string
  bullets: string[]
}

export type ResumeEducation = {
  degree: string
  school: string
  year?: string
  details?: string
}

export type ResumeExtraSection = {
  title: string
  bullets: string[]
}

export type ResumeDocument = {
  contact: ResumeContact
  headline: string
  summary: string
  key_highlights: string[]
  skills: string[]
  experience: ResumeExperience[]
  education: ResumeEducation[]
  certifications?: string[]
  extra_sections?: ResumeExtraSection[]
}

export type ResumeStrategy = {
  ats_keywords: string[]
  keywords_woven: string[]
  interview_hooks: string[]
  recruiter_notes: string[]
  gaps_to_address: string[]
  application_tips: string[]
}

export type ResumeBuilderSource = {
  id: string
  user_id: string
  title: string
  file_name: string
  content_text: string
  word_count: number
  sort_order: number
  created_at: string
  updated_at: string
}

export type ResumeSourceExcerpt = {
  source_id: string
  source_title: string
  excerpt: string
}

export type ResumeBuilderGeneration = {
  id: string
  user_id: string
  target_role: string
  company_name: string
  job_description: string
  resume_document: ResumeDocument
  strategy: ResumeStrategy
  experience_evidence: (ResumeSourceExcerpt | null)[][]
  source_ids: string[]
  created_at: string
  updated_at: string
}

export type ResumeBuilderGenerationListItem = {
  id: string
  target_role: string
  company_name: string
  created_at: string
  headline: string
}
