import type { SupabaseClient } from '@supabase/supabase-js'
import { readSessionCache, writeSessionCache } from '@/lib/ai/session-cache'
import { resolveExperienceEvidence, type EvidenceAnchor } from './evidence'
import type {
  ResumeBuilderGeneration,
  ResumeBuilderGenerationListItem,
  ResumeBuilderSource,
  ResumeDocument,
  ResumeStrategy,
} from './types'
import { sanitizeJsonForStorage, sanitizeResumeStorageText } from './sanitize-text'
import { resumeDocumentSchema } from './validate'

export const RB_MIGRATION_HINT =
  'Resume Builder is not set up in the database yet. Apply supabase/migrations/105_resume_builder.sql in the Supabase SQL editor, then try again.'

export { isMissingResumeBuilderTable } from './errors'

const CACHE_KEY = 'resume_generation_cache'
// Bump when generation semantics change so the previous output isn't reused.
const CACHE_VERSION = 1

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

export function mapGeneration(
  row: Record<string, unknown>,
  sources?: ResumeBuilderSource[]
): ResumeBuilderGeneration {
  const parsed = resumeDocumentSchema.safeParse(row.resume_document)
  const document = parsed.success
    ? parsed.data
    : {
        contact: { name: '' },
        headline: '',
        summary: '',
        key_highlights: [],
        skills: [],
        experience: [],
        education: [],
      }
  const stored = (row.strategy ?? {}) as Record<string, unknown>
  const strategy: ResumeStrategy = {
    ats_keywords: asStringArray(stored.ats_keywords),
    keywords_woven: asStringArray(stored.keywords_woven),
    interview_hooks: asStringArray(stored.interview_hooks),
    recruiter_notes: asStringArray(stored.recruiter_notes),
    gaps_to_address: asStringArray(stored.gaps_to_address),
    application_tips: asStringArray(stored.application_tips),
  }
  const sourceIds = asStringArray(row.source_ids)
  const evidenceAnchors = Array.isArray(stored.evidence_anchors)
    ? stored.evidence_anchors.filter(
        (value): value is EvidenceAnchor =>
          value &&
          typeof value === 'object' &&
          Number.isInteger(value.start) &&
          Number.isInteger(value.end)
      )
    : []
  return {
    id: asString(row.id),
    user_id: asString(row.user_id),
    target_role: asString(row.target_role),
    company_name: asString(row.company_name),
    job_description: asString(row.job_description),
    resume_document: document,
    strategy,
    experience_evidence: sources
      ? resolveExperienceEvidence(document, sources, sourceIds, evidenceAnchors)
      : [],
    source_ids: sourceIds,
    created_at: asString(row.created_at),
    updated_at: asString(row.updated_at),
  }
}

export function mapGenerationListItem(
  row: Record<string, unknown>
): ResumeBuilderGenerationListItem {
  return {
    id: asString(row.id),
    target_role: asString(row.target_role),
    company_name: asString(row.company_name),
    created_at: asString(row.created_at),
    headline: asString(row.headline),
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
    .select('id, target_role, company_name, headline:resume_document->>headline, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) throw error
  return (data ?? []).map((row) => mapGenerationListItem(row as Record<string, unknown>))
}

export async function loadGeneration(
  supabase: SupabaseClient,
  userId: string,
  generationId: string,
  sources?: ResumeBuilderSource[]
): Promise<ResumeBuilderGeneration | null> {
  const { data, error } = await supabase
    .from('resume_builder_generations')
    .select('*')
    .eq('user_id', userId)
    .eq('id', generationId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return mapGeneration(data as Record<string, unknown>, sources)
}

export async function findCachedGeneration(
  supabase: SupabaseClient,
  userId: string,
  inputHash: string,
  sources: ResumeBuilderSource[]
): Promise<ResumeBuilderGeneration | null> {
  const { data, error } = await supabase
    .from('resume_builder_generations')
    .select('*')
    .eq('user_id', userId)
    .eq(`strategy->${CACHE_KEY}->>inputHash`, inputHash)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  if (!data || !readSessionCache<boolean>(data.strategy, CACHE_KEY, inputHash, CACHE_VERSION))
    return null
  return mapGeneration(data, sources)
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
    sources: ResumeBuilderSource[]
    evidenceAnchors: EvidenceAnchor[]
    inputHash: string
  }
): Promise<ResumeBuilderGeneration> {
  const { data, error } = await supabase
    .from('resume_builder_generations')
    .insert({
      user_id: userId,
      target_role: sanitizeResumeStorageText(input.target_role),
      company_name: sanitizeResumeStorageText(input.company_name),
      job_description: sanitizeResumeStorageText(input.job_description),
      // Generation verifies anchors against this already-sanitized document.
      resume_document: input.resume_document,
      strategy: {
        ...sanitizeJsonForStorage(input.strategy),
        evidence_anchors: input.evidenceAnchors,
        ...writeSessionCache(null, CACHE_KEY, input.inputHash, CACHE_VERSION, true),
      },
      source_ids: input.sources.map((source) => source.id),
    })
    .select('*')
    .single()
  if (error) throw error
  return mapGeneration(data as Record<string, unknown>, input.sources)
}

export async function updateGenerationDocument(
  supabase: SupabaseClient,
  userId: string,
  generationId: string,
  resume_document: ResumeDocument,
  updatedAt?: string,
  sources?: ResumeBuilderSource[]
): Promise<ResumeBuilderGeneration | null> {
  const query = supabase
    .from('resume_builder_generations')
    .update({ resume_document })
    .eq('user_id', userId)
    .eq('id', generationId)
  if (updatedAt) query.eq('updated_at', updatedAt)
  const { data, error } = await query.select('*').maybeSingle()
  if (error) throw error
  return data ? mapGeneration(data as Record<string, unknown>, sources) : null
}
