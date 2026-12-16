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
import { resumeDownloadFileName } from '@/lib/resume-builder/download-filename'
import { ResumeReview } from './resume-review'

function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function ResumeBuilderPage() {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(true)
  const [sources, setSources] = useState<ResumeBuilderSource[]>([])
  const [generations, setGenerations] = useState<ResumeBuilderGenerationListItem[]>([])
  const [activeGeneration, setActiveGeneration] = useState<ResumeBuilderGeneration | null>(null)
  const [drafts, setDrafts] = useState<
    Record<string, { document: ResumeDocument; updatedAt: string }>
  >({})
  const [selectedSourceIds, setSelectedSourceIds] = useState<Set<string>>(new Set())
  const [targetRole, setTargetRole] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [jobDescription, setJobDescription] = useState('')
  const [pasteTitle, setPasteTitle] = useState('')
  const [pasteContent, setPasteContent] = useState('')
  const [uploading, setUploading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [reviewAction, setReviewAction] = useState<'open' | 'save' | 'pdf' | 'docx' | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadState = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/modules/resume-builder')
      if (!response.ok) {
        throw new Error(await readResumeBuilderApiError(response, 'Failed to load Resume Builder'))
      }
      const data = await response.json()
      setSources(data.sources ?? [])
      setGenerations(data.generations ?? [])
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
  const availableSourceIds = useMemo(() => new Set(sources.map((source) => source.id)), [sources])
  const activeDraft = activeGeneration ? drafts[activeGeneration.id] : undefined
  const review = activeDraft?.document ?? activeGeneration?.resume_document
  const hasBlankBullet =
    review &&
    [
      ...review.key_highlights,
      ...review.experience.flatMap((role) => role.bullets),
      ...(review.certifications ?? []),
      ...(review.extra_sections ?? []).flatMap((section) => section.bullets),
    ].some((bullet) => !bullet.trim())
  const busy = generating || reviewAction !== null
  const canGenerate =
    selectedSourceIds.size > 0 &&
    targetRole.trim().length >= 2 &&
    jobDescription.trim().length >= 80 &&
    !busy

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

  const runGenerate = async (forceRefresh = false) => {
    setGenerating(true)
    setError(null)
    setNotice(null)
    setReviewError(null)
    try {
      const response = await fetch('/api/modules/resume-builder/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_role: targetRole.trim(),
          company_name: companyName.trim(),
          job_description: jobDescription.trim(),
          source_ids: Array.from(selectedSourceIds),
          forceRefresh,
        }),
      })
      if (!response.ok)
        throw new Error(await readResumeBuilderApiError(response, 'Generation failed'))
      const { generation, fromCache }: { generation: ResumeBuilderGeneration; fromCache: boolean } =
        await response.json()
      setActiveGeneration(generation)
      if (fromCache) {
        setNotice(
          'Opened the saved resume for these inputs. Use Generate a new version to start fresh.'
        )
      } else {
        setGenerations((history) =>
          [
            {
              id: generation.id,
              target_role: generation.target_role,
              company_name: generation.company_name,
              created_at: generation.created_at,
              headline: generation.resume_document.headline,
            },
            ...history,
          ].slice(0, 20)
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed')
    } finally {
      setGenerating(false)
    }
  }

  const openGeneration = async (id: string) => {
    setError(null)
    setNotice(null)
    setReviewError(null)
    setReviewAction('open')
    try {
      const response = await fetch(`/api/modules/resume-builder?generationId=${id}`)
      if (!response.ok)
        throw new Error(await readResumeBuilderApiError(response, 'Failed to open resume'))
      const data = await response.json()
      if (!data.generation) throw new Error('Resume not found')
      setActiveGeneration(data.generation)
      const currentSources: ResumeBuilderSource[] = data.sources ?? []
      setSources(currentSources)
      setSelectedSourceIds((previous) => {
        const ids = currentSources.map((source) => source.id)
        const selected = ids.filter((id) => previous.has(id))
        return new Set(selected.length ? selected : ids)
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open resume')
    } finally {
      setReviewAction(null)
    }
  }

  const changeReview = (document: ResumeDocument) => {
    if (!activeGeneration) return
    const { id, updated_at } = activeGeneration
    setNotice(null)
    setDrafts((current) => ({
      ...current,
      [id]: {
        document,
        updatedAt: current[id]?.updatedAt ?? updated_at,
      },
    }))
  }

  const discardDraft = (id: string) => {
    setDrafts((current) => {
      const next = { ...current }
      delete next[id]
      return next
    })
  }

  const saveReview = async () => {
    if (!activeGeneration || !activeDraft || hasBlankBullet) return
    setReviewAction('save')
    setNotice(null)
    setReviewError(null)
    try {
      const response = await fetch('/api/modules/resume-builder', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          generation_id: activeGeneration.id,
          updated_at: activeDraft.updatedAt,
          resume_document: activeDraft.document,
        }),
      })
      if (!response.ok)
        throw new Error(await readResumeBuilderApiError(response, 'Failed to save edits'))
      const { generation }: { generation: ResumeBuilderGeneration } = await response.json()
      setActiveGeneration(generation)
      discardDraft(generation.id)
      setNotice('Edits saved to this resume.')
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Failed to save edits')
    } finally {
      setReviewAction(null)
    }
  }

  const downloadResume = async (format: 'pdf' | 'docx') => {
    if (!activeGeneration || !review || hasBlankBullet) return
    setReviewAction(format)
    setNotice(null)
    setReviewError(null)
    try {
      const path = `/api/modules/resume-builder/generations/${activeGeneration.id}/download?format=${format}`
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resume_document: review }),
      })
      if (!response.ok)
        throw new Error(await readResumeBuilderApiError(response, 'Download failed'))
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = resumeDownloadFileName(review, activeGeneration.target_role, format)
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Download failed')
    } finally {
      setReviewAction(null)
    }
  }

  const strategySections = useMemo(() => {
    if (!activeGeneration) return []
    const s = activeGeneration.strategy
    return [
      { title: 'Recruiter read', items: s.recruiter_notes },
      { title: 'Interview hooks', items: s.interview_hooks },
      { title: 'Keywords to double-check', items: s.keywords_woven },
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
                  Tailor a resume from your own sources, check the evidence, and edit it before
                  downloading as PDF or Word.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8">
        {error && (
          <div
            role="alert"
            className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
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
                          aria-label={`Use ${source.title}`}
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
                          disabled={busy}
                          onClick={() => void openGeneration(item.id)}
                          aria-current={activeGeneration?.id === item.id ? 'true' : undefined}
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-left hover:border-sky-300 hover:bg-sky-50/50 aria-[current=true]:border-sky-500 disabled:opacity-50"
                        >
                          <p className="font-medium text-slate-900">{item.target_role}</p>
                          <p className="text-xs text-slate-500">
                            {item.company_name || 'Company not set'} · {formatDate(item.created_at)}
                            {drafts[item.id] ? ' · Unsaved edits' : ''}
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
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={!canGenerate}
                    onClick={() => void runGenerate()}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {generating ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    Generate tailored resume
                  </button>
                  {activeGeneration && (
                    <button
                      type="button"
                      disabled={!canGenerate}
                      onClick={() => void runGenerate(true)}
                      className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Generate a new version
                    </button>
                  )}
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Uses the selected resumes to draft for this role. Check the source excerpts and
                  correct or remove any claims you can’t support.
                </p>
              </section>

              {activeGeneration && review ? (
                <div className="grid gap-6 xl:grid-cols-5">
                  <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm xl:col-span-3">
                    <div className="mb-4">
                      <h2 className="font-semibold text-slate-900">Review your tailored resume</h2>
                      <p className="text-sm text-slate-600">
                        {[activeGeneration.target_role, activeGeneration.company_name]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    {notice && (
                      <p role="status" className="mb-4 text-sm text-sky-800">
                        {notice}
                      </p>
                    )}
                    <ResumeReview
                      key={activeGeneration.id}
                      document={review}
                      generation={activeGeneration}
                      availableSourceIds={availableSourceIds}
                      onChange={changeReview}
                      disabled={busy}
                    />
                    <div className="mt-6 space-y-3 border-t border-slate-200 pt-4">
                      <p className="text-sm text-slate-700">
                        Downloads use the text shown above. Save edits to keep them in this resume
                        when you return.
                      </p>
                      {hasBlankBullet && (
                        <p role="status" className="text-sm text-amber-900">
                          Fill in or remove empty bullets before saving or downloading.
                        </p>
                      )}
                      {reviewError && (
                        <p role="alert" className="text-sm text-red-800">
                          {reviewError}
                        </p>
                      )}
                      {activeDraft && (
                        <div className="flex flex-wrap items-center gap-3 text-sm">
                          <button
                            type="button"
                            disabled={busy || hasBlankBullet}
                            onClick={() => void saveReview()}
                            className="rounded-lg border border-slate-300 px-3 py-2 font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-50"
                          >
                            {reviewAction === 'save' ? 'Saving…' : 'Save edits'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              discardDraft(activeGeneration.id)
                              setReviewError(null)
                            }}
                            className="text-slate-600 underline disabled:opacity-50"
                          >
                            Discard unsaved edits
                          </button>
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {(['pdf', 'docx'] as const).map((format) => (
                          <button
                            key={format}
                            type="button"
                            disabled={busy || hasBlankBullet}
                            onClick={() => void downloadResume(format)}
                            className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
                          >
                            <Download className="h-4 w-4" aria-hidden="true" />
                            {reviewAction === format
                              ? 'Preparing…'
                              : `Download ${format === 'pdf' ? 'PDF' : 'Word'}`}
                          </button>
                        ))}
                      </div>
                    </div>
                  </section>

                  <section aria-label="Drafting notes" className="space-y-4 xl:col-span-2">
                    {strategySections.length > 0 && (
                      <p className="text-xs text-slate-600">
                        Drafting notes describe the generated version and may not reflect your
                        edits.
                      </p>
                    )}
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
