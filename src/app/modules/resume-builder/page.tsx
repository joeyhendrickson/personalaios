'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Sparkles,
  Target,
  Trash2,
  Upload,
} from 'lucide-react'
import type {
  ResumeBuilderGeneration,
  ResumeBuilderGenerationListItem,
  ResumeBuilderSource,
  ResumeDocument,
} from '@/lib/resume-builder/types'
import { readResumeBuilderApiError } from '@/lib/resume-builder/api-client'
import { MAX_RESUME_SOURCES } from '@/lib/resume-builder/constants'

function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function ResumePreview({ document }: { document: ResumeDocument }) {
  return (
    <div className="space-y-5 text-sm text-slate-800">
      <div>
        <h3 className="text-xl font-bold text-slate-900">{document.contact.name || 'Your name'}</h3>
        {document.headline && (
          <p className="mt-1 font-medium text-slate-700">{document.headline}</p>
        )}
        <p className="mt-1 text-xs text-slate-500">
          {[document.contact.email, document.contact.phone, document.contact.location]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>

      {document.summary && (
        <section>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Summary</h4>
          <p className="mt-2 leading-relaxed">{document.summary}</p>
        </section>
      )}

      {document.key_highlights.length > 0 && (
        <section>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Highlights
          </h4>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {document.key_highlights.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      {document.skills.length > 0 && (
        <section>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Skills</h4>
          <p className="mt-2">{document.skills.join(' · ')}</p>
        </section>
      )}

      {document.experience.map((role) => (
        <section key={`${role.company}-${role.title}`}>
          <h4 className="font-semibold text-slate-900">
            {role.title} — {role.company}
          </h4>
          <p className="text-xs text-slate-500">
            {[role.start_date, role.end_date].filter(Boolean).join(' – ')}
            {role.location ? ` · ${role.location}` : ''}
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {role.bullets.map((bullet) => (
              <li key={bullet}>{bullet}</li>
            ))}
          </ul>
        </section>
      ))}

      {document.education.map((edu) => (
        <section key={`${edu.school}-${edu.degree}`}>
          <h4 className="font-semibold text-slate-900">
            {edu.degree} — {edu.school}
          </h4>
          {edu.year && <p className="text-xs text-slate-500">{edu.year}</p>}
          {edu.details && <p className="mt-1">{edu.details}</p>}
        </section>
      ))}
    </div>
  )
}

export default function ResumeBuilderPage() {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(true)
  const [sources, setSources] = useState<ResumeBuilderSource[]>([])
  const [generations, setGenerations] = useState<ResumeBuilderGenerationListItem[]>([])
  const [activeGeneration, setActiveGeneration] = useState<ResumeBuilderGeneration | null>(null)
  const [selectedSourceIds, setSelectedSourceIds] = useState<Set<string>>(new Set())
  const [targetRole, setTargetRole] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [jobDescription, setJobDescription] = useState('')
  const [pasteTitle, setPasteTitle] = useState('')
  const [pasteContent, setPasteContent] = useState('')
  const [uploading, setUploading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadState = useCallback(async (generationId?: string) => {
    setLoading(true)
    setError(null)
    try {
      const query = generationId ? `?generationId=${generationId}` : ''
      const response = await fetch(`/api/modules/resume-builder${query}`)
      if (!response.ok) {
        throw new Error(await readResumeBuilderApiError(response, 'Failed to load Resume Builder'))
      }
      const data = await response.json()
      setSources(data.sources ?? [])
      setGenerations(data.generations ?? [])
      if (data.generation) setActiveGeneration(data.generation)
      setSelectedSourceIds((prev) => {
        if (prev.size > 0) return prev
        return new Set((data.sources ?? []).map((source: ResumeBuilderSource) => source.id))
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadState()
  }, [loadState])

  const slotsRemaining = MAX_RESUME_SOURCES - sources.length
  const canGenerate =
    sources.length > 0 &&
    targetRole.trim().length >= 2 &&
    jobDescription.trim().length >= 80 &&
    !generating

  const matchScore = activeGeneration?.strategy.match_score ?? null

  const toggleSource = (id: string) => {
    setSelectedSourceIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        if (next.size === 1) return next
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const uploadFile = async (file: File) => {
    setUploading(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      if (pasteTitle.trim()) formData.append('title', pasteTitle.trim())
      const response = await fetch('/api/modules/resume-builder/sources', {
        method: 'POST',
        body: formData,
      })
      if (!response.ok) {
        throw new Error(await readResumeBuilderApiError(response, 'Failed to upload resume'))
      }
      const data = await response.json()
      setSources(data.sources ?? [])
      setPasteTitle('')
      setSelectedSourceIds((prev) => {
        const next = new Set(prev)
        if (data.source?.id) next.add(data.source.id)
        return next
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  const pasteResume = async () => {
    if (!pasteContent.trim()) return
    setUploading(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append('content', pasteContent.trim())
      if (pasteTitle.trim()) formData.append('title', pasteTitle.trim())
      const response = await fetch('/api/modules/resume-builder/sources', {
        method: 'POST',
        body: formData,
      })
      if (!response.ok) {
        throw new Error(await readResumeBuilderApiError(response, 'Failed to save resume'))
      }
      const data = await response.json()
      setSources(data.sources ?? [])
      setPasteContent('')
      setPasteTitle('')
      setSelectedSourceIds((prev) => {
        const next = new Set(prev)
        if (data.source?.id) next.add(data.source.id)
        return next
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setUploading(false)
    }
  }

  const deleteSource = async (id: string) => {
    setError(null)
    try {
      const response = await fetch(`/api/modules/resume-builder/sources?id=${id}`, {
        method: 'DELETE',
      })
      if (!response.ok) {
        throw new Error(await readResumeBuilderApiError(response, 'Failed to delete resume'))
      }
      const data = await response.json()
      setSources(data.sources ?? [])
      setSelectedSourceIds((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  const runGenerate = async () => {
    setGenerating(true)
    setError(null)
    try {
      const response = await fetch('/api/modules/resume-builder/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_role: targetRole.trim(),
          company_name: companyName.trim(),
          job_description: jobDescription.trim(),
          source_ids: Array.from(selectedSourceIds),
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Generation failed')
      setActiveGeneration(data.generation)
      await loadState(data.generation.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed')
    } finally {
      setGenerating(false)
    }
  }

  const openGeneration = async (id: string) => {
    setError(null)
    try {
      const response = await fetch(`/api/modules/resume-builder?generationId=${id}`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Failed to open resume')
      setActiveGeneration(data.generation)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open resume')
    }
  }

  const downloadResume = (format: 'pdf' | 'docx') => {
    if (!activeGeneration) return
    const query = format === 'docx' ? '?format=docx' : ''
    window.location.href = `/api/modules/resume-builder/generations/${activeGeneration.id}/download${query}`
  }

  const strategySections = useMemo(() => {
    if (!activeGeneration) return []
    const s = activeGeneration.strategy
    return [
      { title: 'Recruiter read', items: s.recruiter_notes },
      { title: 'Interview hooks', items: s.interview_hooks },
      { title: 'ATS keywords woven in', items: s.keywords_woven },
      { title: 'Gaps to address honestly', items: s.gaps_to_address },
      { title: 'Application tips', items: s.application_tips },
    ].filter((section) => section.items.length > 0)
  }, [activeGeneration])

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-sky-50">
      <div className="border-b border-slate-200 bg-white/90 backdrop-blur-sm">
        <div className="container mx-auto flex flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div className="flex items-center gap-4">
            <Link
              href="/modules"
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
              Stacks
            </Link>
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-sky-100 p-2 text-sky-800">
                <Briefcase className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">Resume Builder</h1>
                <p className="text-sm text-slate-600">
                  Upload your resume versions, paste a job description, and generate an
                  interview-ready resume tailored to the role — download PDF or Word.
                </p>
              </div>
            </div>
          </div>
          {activeGeneration && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadResume('pdf')}
                className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-sky-800"
              >
                <Download className="h-4 w-4" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={() => downloadResume('docx')}
                className="inline-flex items-center gap-2 rounded-lg border border-sky-300 bg-white px-4 py-2.5 text-sm font-semibold text-sky-900 shadow-sm hover:bg-sky-50"
              >
                <Download className="h-4 w-4" />
                Download Word
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="container mx-auto px-6 py-8">
        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-24 text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Loading Resume Builder…
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-4">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-semibold text-slate-900">Your resume library</h2>
                  <span className="text-xs text-slate-500">
                    {sources.length}/{MAX_RESUME_SOURCES}
                  </span>
                </div>
                <p className="mb-4 text-sm text-slate-600">
                  Store up to ten versions — old resumes, industry variants, or leadership vs IC
                  formats. Select which ones to merge for each application.
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  accept=".txt,.md,.html,.htm,.json,.csv,.pdf,.doc,.docx,.rtf"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (file) void uploadFile(file)
                    event.target.value = ''
                  }}
                />

                <button
                  type="button"
                  disabled={uploading || slotsRemaining <= 0}
                  onClick={() => fileInputRef.current?.click()}
                  className="mb-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-sky-300 bg-sky-50/50 px-4 py-3 text-sm font-medium text-sky-900 hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  Upload resume file
                </button>

                <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                  <input
                    type="text"
                    value={pasteTitle}
                    onChange={(e) => setPasteTitle(e.target.value)}
                    placeholder="Label (optional)"
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  />
                  <textarea
                    value={pasteContent}
                    onChange={(e) => setPasteContent(e.target.value)}
                    placeholder="Or paste resume text here…"
                    rows={4}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    disabled={uploading || slotsRemaining <= 0 || !pasteContent.trim()}
                    onClick={() => void pasteResume()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm font-medium text-white hover:bg-slate-900 disabled:opacity-50"
                  >
                    <FileText className="h-4 w-4" />
                    Save pasted resume
                  </button>
                </div>

                <ul className="mt-4 space-y-2">
                  {sources.map((source) => {
                    const selected = selectedSourceIds.has(source.id)
                    return (
                      <li
                        key={source.id}
                        className={`flex items-start gap-3 rounded-lg border px-3 py-3 ${
                          selected ? 'border-sky-300 bg-sky-50/60' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSource(source.id)}
                          className="mt-0.5 shrink-0"
                          aria-pressed={selected}
                        >
                          <CheckCircle2
                            className={`h-5 w-5 ${selected ? 'text-sky-600' : 'text-slate-300'}`}
                          />
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-slate-900">{source.title}</p>
                          <p className="text-xs text-slate-500">
                            {source.word_count} words · {source.file_name}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void deleteSource(source.id)}
                          className="text-slate-400 hover:text-red-600"
                          aria-label={`Delete ${source.title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    )
                  })}
                  {sources.length === 0 && (
                    <li className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">
                      No resumes yet. Upload or paste your first copy.
                    </li>
                  )}
                </ul>
              </section>

              {generations.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="mb-3 font-semibold text-slate-900">Past tailored resumes</h2>
                  <ul className="space-y-2">
                    {generations.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => void openGeneration(item.id)}
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-left hover:border-sky-300 hover:bg-sky-50/50"
                        >
                          <p className="font-medium text-slate-900">{item.target_role}</p>
                          <p className="text-xs text-slate-500">
                            {item.company_name || 'Company not set'} · {formatDate(item.created_at)}
                            {item.match_score != null ? ` · ${item.match_score}% fit` : ''}
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <div className="space-y-6 lg:col-span-8">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center gap-2">
                  <Target className="h-5 w-5 text-sky-700" />
                  <h2 className="font-semibold text-slate-900">Target role</h2>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-slate-700">Role title</span>
                    <input
                      value={targetRole}
                      onChange={(e) => setTargetRole(e.target.value)}
                      placeholder="Senior Product Manager"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-slate-700">
                      Company (optional)
                    </span>
                    <input
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Acme Corp"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2"
                    />
                  </label>
                </div>
                <label className="mt-4 block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Job description</span>
                  <textarea
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    rows={12}
                    placeholder="Paste the full job posting — responsibilities, requirements, and nice-to-haves."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs leading-relaxed md:text-sm"
                  />
                </label>
                <button
                  type="button"
                  disabled={!canGenerate}
                  onClick={() => void runGenerate()}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {generating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Generate tailored resume
                </button>
                <p className="mt-2 text-xs text-slate-500">
                  Uses ATS-aware structure, recruiter scan patterns, and keyword alignment — without
                  inventing experience that is not in your sources.
                </p>
              </section>

              {activeGeneration ? (
                <div className="grid gap-6 xl:grid-cols-5">
                  <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm xl:col-span-3">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-semibold text-slate-900">Tailored resume</h2>
                      {matchScore != null && (
                        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                          ~{matchScore}% role fit
                        </span>
                      )}
                    </div>
                    <ResumePreview document={activeGeneration.resume_document} />
                  </section>

                  <section className="space-y-4 xl:col-span-2">
                    {strategySections.map((section) => (
                      <div
                        key={section.title}
                        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                      >
                        <h3 className="text-sm font-semibold text-slate-900">{section.title}</h3>
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                          {section.items.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </section>
                </div>
              ) : (
                <section className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-10 text-center text-slate-500">
                  Add resume sources and a job description, then generate your first tailored
                  version.
                </section>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
