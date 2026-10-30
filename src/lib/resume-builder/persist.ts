import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  ResumeBuilderGeneration,
  ResumeBuilderGenerationListItem,
  ResumeBuilderSource,
  ResumeDocument,
  ResumeStrategy,
} from './types'
import { sanitizeJsonForStorage, sanitizeResumeStorageText } from './sanitize-text'

export const RB_MIGRATION_HINT =
  'Resume Builder is not set up in the database yet. Apply supabase/migrations/105_resume_builder.sql in the Supabase SQL editor, then try again.'

export { isMissingResumeBuilderTable } from './errors'

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string')
}

export function mapSource(row: Record<string, unknown>): ResumeBuilderSource {
  return {
    id: asString(row.id),
    user_id: asString(row.user_id),
    title: asString(row.title),
    file_name: asString(row.file_name),
    content_text: asString(row.content_text),
    word_count: asNumber(row.word_count),
    sort_order: asNumber(row.sort_order),
    created_at: asString(row.created_at),
    updated_at: asString(row.updated_at),
  }
}

export function mapGeneration(row: Record<string, unknown>): ResumeBuilderGeneration {
  return {
    id: asString(row.id),
    user_id: asString(row.user_id),
    target_role: asString(row.target_role),
    company_name: asString(row.company_name),
    job_description: asString(row.job_description),
    resume_document: (row.resume_document as ResumeDocument) ?? {
      contact: { name: '' },
      headline: '',
      summary: '',
      key_highlights: [],
      skills: [],
      experience: [],
      education: [],
    },
    strategy: (row.strategy as ResumeStrategy) ?? {
      match_score: 0,
      ats_keywords: [],
      keywords_woven: [],
      interview_hooks: [],
      recruiter_notes: [],
      gaps_to_address: [],
      application_tips: [],
    },
    source_ids: asStringArray(row.source_ids),
    created_at: asString(row.created_at),
    updated_at: asString(row.updated_at),
  }
}

export function mapGenerationListItem(
  row: Record<string, unknown>
): ResumeBuilderGenerationListItem {
  const doc = row.resume_document as ResumeDocument | undefined
  const strategy = row.strategy as ResumeStrategy | undefined
  return {
    id: asString(row.id),
    target_role: asString(row.target_role),
    company_name: asString(row.company_name),
    match_score: strategy?.match_score ?? null,
    created_at: asString(row.created_at),
    headline: doc?.headline ?? '',
  }
}

export async function listSources(
  supabase: SupabaseClient,
  userId: string
): Promise<ResumeBuilderSource[]> {
  const { data, error } = await supabase
    .from('resume_builder_sources')
    .select('*')
    .eq('user_id', userId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })

  if (error) throw error
  return (data ?? []).map((row) => mapSource(row as Record<string, unknown>))
}

export async function countSources(supabase: SupabaseClient, userId: string): Promise<number> {
  const { count, error } = await supabase
    .from('resume_builder_sources')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
  if (error) throw error
  return count ?? 0
}

export async function insertSource(
  supabase: SupabaseClient,
  userId: string,
  input: {
    title: string
    file_name: string
    content_text: string
    word_count: number
    sort_order: number
  }
): Promise<ResumeBuilderSource> {
  const { data, error } = await supabase
    .from('resume_builder_sources')
    .insert({
      user_id: userId,
      title: sanitizeResumeStorageText(input.title),
      file_name: sanitizeResumeStorageText(input.file_name),
      content_text: sanitizeResumeStorageText(input.content_text),
      word_count: input.word_count,
      sort_order: input.sort_order,
    })
    .select('*')
    .single()
  if (error) throw error
  return mapSource(data as Record<string, unknown>)
}

export async function deleteSource(
  supabase: SupabaseClient,
  userId: string,
  sourceId: string
): Promise<void> {
  const { error } = await supabase
    .from('resume_builder_sources')
    .delete()
    .eq('user_id', userId)
    .eq('id', sourceId)
  if (error) throw error
}

export async function listGenerations(
  supabase: SupabaseClient,
  userId: string,
  limit = 20
): Promise<ResumeBuilderGenerationListItem[]> {
  const { data, error } = await supabase
    .from('resume_builder_generations')
    .select('id, target_role, company_name, resume_document, strategy, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) throw error
  return (data ?? []).map((row) => mapGenerationListItem(row as Record<string, unknown>))
}

export async function loadGeneration(
  supabase: SupabaseClient,
  userId: string,
  generationId: string
): Promise<ResumeBuilderGeneration | null> {
  const { data, error } = await supabase
    .from('resume_builder_generations')
    .select('*')
    .eq('user_id', userId)
    .eq('id', generationId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return mapGeneration(data as Record<string, unknown>)
}

export async function insertGeneration(
  supabase: SupabaseClient,
  userId: string,
  input: {
    target_role: string
    company_name: string
    job_description: string
    resume_document: ResumeDocument
    strategy: ResumeStrategy
    source_ids: string[]
  }
): Promise<ResumeBuilderGeneration> {
  const { data, error } = await supabase
    .from('resume_builder_generations')
    .insert({
      user_id: userId,
      target_role: sanitizeResumeStorageText(input.target_role),
      company_name: sanitizeResumeStorageText(input.company_name),
      job_description: sanitizeResumeStorageText(input.job_description),
      resume_document: sanitizeJsonForStorage(input.resume_document),
      strategy: sanitizeJsonForStorage(input.strategy),
      source_ids: input.source_ids,
    })
    .select('*')
    .single()
  if (error) throw error
  return mapGeneration(data as Record<string, unknown>)
}

export async function updateGenerationDocument(
  supabase: SupabaseClient,
  userId: string,
  generationId: string,
  resume_document: ResumeDocument
): Promise<ResumeBuilderGeneration> {
  const { data, error } = await supabase
    .from('resume_builder_generations')
    .update({ resume_document: sanitizeJsonForStorage(resume_document) })
    .eq('user_id', userId)
    .eq('id', generationId)
    .select('*')
    .single()
  if (error) throw error
  return mapGeneration(data as Record<string, unknown>)
}
