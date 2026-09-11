'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, FileText, Loader2, Plus, Sparkles, Trash2, Upload, User } from 'lucide-react'
import {
  ABOUT_ME_SOURCE_LABELS,
  ABOUT_ME_SOURCE_TYPES,
  type AboutMeSourceType,
} from '@/lib/about-me/constants'

type DocumentRow = {
  id: string
  source_type: string
  title: string | null
  file_name: string
  word_count: number
  created_at: string
}

type PersonalityAttribute = {
  name: string
  category?: string
  evidence?: string
  confidence?: number
  assumption?: string
}

type PersonalityProfile = {
  personality_summary: string
  traits: string[]
  attributes?: PersonalityAttribute[]
  personality_confidence?: number | null
  zodiac_sign: string | null
  zodiac_display: string | null
  zodiac_source: string
  zodiac_notes: string
  birthdate_iso: string | null
  document_count: number
  total_words: number
  confirmed_interaction_count?: number
  myers_briggs?: string | null
  myers_briggs_rationale?: string | null
  recommendations?: {
    books?: Array<{ title: string; author?: string; why?: string }>
    movies?: Array<{ title: string; why?: string }>
    songs?: Array<{ title: string; artist?: string; why?: string }>
  } | null
  last_generated_at: string
}

type UnderstandingSnapshot = {
  score: number
  level: string
  label: string
  breakdown: Record<string, number>
  nextAction: string
  weeklyStreak: number
  confirmationCount: number
  confirmationsNeeded: number
  personalityConfidence: number
  myersBriggsUnlocked: boolean
  recommendationsUnlocked: boolean
}

function displayTitle(doc: DocumentRow): string {
  const title = doc.title?.trim()
  if (title && title !== doc.file_name) return title
  return doc.file_name
}

export default function AboutMeModulePage() {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(true)
  const [documents, setDocuments] = useState<DocumentRow[]>([])
  const [totalWords, setTotalWords] = useState(0)
  const [profile, setProfile] = useState<PersonalityProfile | null>(null)
  const [understanding, setUnderstanding] = useState<UnderstandingSnapshot | null>(null)
  const [sourceType, setSourceType] = useState<AboutMeSourceType>('writing')
  const [title, setTitle] = useState('')
  const [pasteText, setPasteText] = useState('')
  const [uploading, setUploading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [docsRes, profileRes] = await Promise.all([
        fetch('/api/about-me/documents', { cache: 'no-store' }),
        fetch('/api/about-me/profile', { cache: 'no-store' }),
      ])
      const docsJson = await docsRes.json()
      if (!docsRes.ok) {
        setError(docsJson?.error || 'Could not load your saved About Me files.')
        setDocuments([])
        setTotalWords(0)
      } else {
        setDocuments(docsJson.documents ?? [])
        setTotalWords(docsJson.totalWords ?? 0)
      }

      if (profileRes.ok) {
        const profileJson = await profileRes.json()
        setProfile(profileJson.profile ?? null)
        setUnderstanding(profileJson.understanding ?? null)
      }
    } catch (e) {
      console.error('Failed to load About Me data', e)
      setError('Could not load your saved About Me files.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setUploading(true)
    setError(null)
    setSuccess(null)
    try {
      for (const file of Array.from(files)) {
        const formData = new FormData()
        formData.append('file', file)
        formData.append('source_type', sourceType)
        if (title.trim()) formData.append('title', title.trim())
        const res = await fetch('/api/about-me/documents', { method: 'POST', body: formData })
        const json = await res.json()
        if (!res.ok) throw new Error(json?.error || `Could not upload ${file.name}`)
      }
      setTitle('')
      setSuccess('Saved to your account. This file will still be here when you come back.')
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handlePasteSave = async () => {
    if (!pasteText.trim()) {
      setError('Paste some writing first.')
      return
    }
    setUploading(true)
    setError(null)
    setSuccess(null)
    try {
      const res = await fetch('/api/about-me/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content_text: pasteText,
          title: title.trim() || 'Pasted notes',
          source_type: sourceType,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Could not save notes')
      setPasteText('')
      setTitle('')
      setSuccess('Saved to your account. These notes will still be here when you come back.')
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (doc: DocumentRow) => {
    if (!confirm(`Remove “${displayTitle(doc)}” from About Me?`)) return
    const res = await fetch(`/api/about-me/documents?id=${doc.id}`, { method: 'DELETE' })
    if (res.ok) await load()
  }

  const handleGeneratePersonality = async () => {
    setGenerating(true)
    setError(null)
    setSuccess(null)
    try {
      const res = await fetch('/api/about-me/profile', { method: 'POST' })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Could not generate personality summary')
      setProfile(json.profile ?? null)
      setUnderstanding(json.understanding ?? null)
      setSuccess('Personality summary saved. It will still be here when you come back.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Personality summary failed')
    } finally {
      setGenerating(false)
    }
  }

  const zodiacLabel =
    profile?.zodiac_source === 'birthdate'
      ? 'from a birthdate in your files'
      : profile?.zodiac_source === 'explicit_mention'
        ? 'named in your files'
        : profile?.zodiac_source === 'both'
          ? 'named and matched to a birthdate'
          : profile?.zodiac_source === 'conflict'
            ? 'conflicting clues — no single sign assumed'
            : 'not found in your files'

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50">
      <div className="bg-white/80 backdrop-blur-sm border-b border-gray-200">
        <div className="container mx-auto px-6 py-6">
          <div className="flex items-center gap-4">
            <Link href="/modules">
              <button className="inline-flex items-center gap-2 text-sm px-3 py-2 rounded-md hover:bg-gray-100">
                <ArrowLeft className="h-4 w-4" />
                Stacks
              </button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-black flex items-center gap-3">
                <User className="h-6 w-6 text-blue-600" />
                About Me
              </h1>
              <p className="text-sm text-gray-600">
                Upload writings, blogs, resumes, website copy, or Facebook exports so the Advisor
                can understand you more holistically.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8 space-y-6 max-w-4xl pb-36">
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <p className="text-sm text-gray-700">
            About Me is your life archive — not a writing-style trainer. Use{' '}
            <Link href="/modules/write-in-my-voice" className="text-blue-600 hover:underline">
              Write In My Voice
            </Link>{' '}
            for tone. What you save here is stored in your account, indexed for the Advisor, and
            still here when you leave and come back. You do not need to reupload it. The point is
            not to collect labels — it is to help you hit your goals and feel better in real life.
          </p>
          <p className="mt-3 text-xs text-gray-500">
            {documents.length} file{documents.length === 1 ? '' : 's'} saved · {totalWords} words
            indexed
          </p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg p-4 text-sm">
            {error}
          </div>
        )}
        {success && (
          <div className="bg-green-50 border border-green-200 text-green-800 rounded-lg p-4 text-sm">
            {success}
          </div>
        )}

        <div className="bg-white rounded-lg border border-gray-200 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-gray-900">Personality summary</h2>
              <p className="mt-1 text-sm text-gray-600">
                Generate a saved reading from your files — including a possible zodiac sign if a
                birthdate or astrological sign appears.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGeneratePersonality}
              disabled={generating || documents.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {profile ? 'Regenerate personality summary' : 'Generate personality summary'}
            </button>
          </div>

          {profile ? (
            <div className="rounded-lg border border-indigo-100 bg-indigo-50/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-indigo-900">
                <span className="font-medium bg-white border border-indigo-200 rounded-full px-2.5 py-0.5">
                  {profile.zodiac_display
                    ? `${profile.zodiac_display} · ${zodiacLabel}`
                    : `Zodiac ${zodiacLabel}`}
                </span>
                <span className="text-indigo-700">
                  Saved {new Date(profile.last_generated_at).toLocaleString()} · based on{' '}
                  {profile.document_count} file{profile.document_count === 1 ? '' : 's'}
                </span>
              </div>
              {profile.zodiac_notes && (
                <p className="text-sm text-indigo-950">{profile.zodiac_notes}</p>
              )}
              <div className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
                {profile.personality_summary}
              </div>
              {profile.traits.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {profile.traits.map((trait) => (
                    <li
                      key={trait}
                      className="text-xs font-medium text-indigo-900 bg-white border border-indigo-200 rounded-full px-2.5 py-1"
                    >
                      {trait}
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-gray-500">
                Zodiac notes use traditional / popular associations only when a sign can be read
                from your documents. They are not a diagnosis.
              </p>
              {typeof profile.personality_confidence === 'number' && (
                <p className="text-xs text-indigo-800">
                  Profile confidence: {Math.round(profile.personality_confidence * 100)}%. The
                  Advisor starts confirming this reading in chat at 90%.
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-gray-600">
              {documents.length === 0
                ? 'Save a file first, then generate a personality summary. The summary is stored so you do not have to recreate it.'
                : 'No summary yet. Generate one from the files already saved to your account.'}
            </p>
          )}
        </div>

        {profile && (profile.attributes?.length || 0) > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 p-5 space-y-3">
            <h2 className="font-semibold text-gray-900">Attributes</h2>
            <p className="text-sm text-gray-600">
              Recurring patterns in your files, named so the Advisor can keep using the same
              personality assumptions.
            </p>
            <ul className="space-y-2">
              {profile.attributes!.map((attr) => (
                <li
                  key={attr.name}
                  className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-gray-900 capitalize">
                      {attr.name}
                    </span>
                    {attr.category && (
                      <span className="text-xs text-gray-600 bg-white border border-gray-200 rounded-full px-2 py-0.5">
                        {attr.category}
                      </span>
                    )}
                    {typeof attr.confidence === 'number' && (
                      <span className="text-xs text-gray-500">
                        {Math.round(attr.confidence * 100)}%
                      </span>
                    )}
                  </div>
                  {attr.assumption && (
                    <p className="mt-1 text-sm text-gray-800">{attr.assumption}</p>
                  )}
                  {attr.evidence && <p className="mt-1 text-xs text-gray-600">{attr.evidence}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="bg-white rounded-lg border border-gray-200 p-5 space-y-3">
          <h2 className="font-semibold text-gray-900">Myers-Briggs and taste unlocks</h2>
          <p className="text-sm text-gray-600">
            When the personality reading is at least 90% confident, the Advisor tests those
            assumptions in conversation. After 10 matching chats — and not before — About Me
            estimates a Myers-Briggs type plus 3 books, 3 movies, and 5 songs.
          </p>
          <p className="text-sm text-gray-800">
            Matching conversations: {profile?.confirmed_interaction_count ?? 0} / 10
            {typeof profile?.personality_confidence === 'number'
              ? ` · profile ${Math.round(profile.personality_confidence * 100)}%`
              : ''}
          </p>
          <div className="h-2 rounded-full bg-gray-200 overflow-hidden">
            <div
              className="h-full bg-amber-500"
              style={{
                width: `${Math.min(100, ((profile?.confirmed_interaction_count ?? 0) / 10) * 100)}%`,
              }}
            />
          </div>
          {understanding?.myersBriggsUnlocked && profile?.myers_briggs ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-2">
              <p className="text-lg font-semibold text-amber-950">{profile.myers_briggs}</p>
              {profile.myers_briggs_rationale && (
                <p className="text-sm text-amber-950">{profile.myers_briggs_rationale}</p>
              )}
              <p className="text-xs text-amber-800">
                An assumption after confirmed conversations — not a formal test.
              </p>
            </div>
          ) : (
            <p className="text-sm text-gray-600">
              Myers-Briggs stays locked until the Advisor confirms 10 aligned conversations and the
              profile is high-confidence.
            </p>
          )}
          {understanding?.recommendationsUnlocked && profile?.recommendations ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Books</h3>
                <ul className="space-y-2">
                  {(profile.recommendations.books ?? []).map((book) => (
                    <li key={book.title} className="text-sm text-gray-800">
                      <span className="font-medium">{book.title}</span>
                      {book.author ? ` — ${book.author}` : ''}
                      {book.why ? (
                        <span className="block text-xs text-gray-500">{book.why}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Movies</h3>
                <ul className="space-y-2">
                  {(profile.recommendations.movies ?? []).map((movie) => (
                    <li key={movie.title} className="text-sm text-gray-800">
                      <span className="font-medium">{movie.title}</span>
                      {movie.why ? (
                        <span className="block text-xs text-gray-500">{movie.why}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Songs</h3>
                <ul className="space-y-2">
                  {(profile.recommendations.songs ?? []).map((song) => (
                    <li key={`${song.title}-${song.artist}`} className="text-sm text-gray-800">
                      <span className="font-medium">{song.title}</span>
                      {song.artist ? ` — ${song.artist}` : ''}
                      {song.why ? (
                        <span className="block text-xs text-gray-500">{song.why}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="text-xs text-gray-500">
              Media picks unlock with Myers-Briggs after those 10 matching conversations and a
              sturdy archive.
            </p>
          )}
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-5 space-y-4">
          <h2 className="font-semibold text-gray-900">Add to About Me</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-gray-900">Source</label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as AboutMeSourceType)}
                className="mt-2 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              >
                {ABOUT_ME_SOURCE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {ABOUT_ME_SOURCE_LABELS[type]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-900">Title (optional)</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-2 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                placeholder="College essay, 2019 resume, About page…"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.json,.csv,.html,.htm"
              multiple
              className="hidden"
              onChange={(e) => handleUploadFiles(e.target.files)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              Upload files
            </button>
            <p className="text-xs text-gray-500 self-center">
              .txt, .md, .json, .csv, or .html · 5 MB each
            </p>
          </div>

          <div>
            <label className="text-sm font-medium text-gray-900">Or paste text</label>
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              rows={6}
              className="mt-2 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Paste a blog post, bio, journal excerpt, or Facebook export text…"
            />
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={handlePasteSave}
                disabled={uploading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Save pasted text
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <h2 className="font-semibold text-gray-900 mb-1">Uploaded files</h2>
          <p className="text-sm text-gray-600 mb-4">
            Everything in this list is stored on your account. Leave the site and it will still be
            here.
          </p>
          {loading ? (
            <p className="text-sm text-gray-600">Loading…</p>
          ) : documents.length === 0 ? (
            <p className="text-sm text-gray-600">
              No files saved yet. Add a few pieces of your life so the Advisor has more than this
              week’s tasks to go on.
            </p>
          ) : (
            <ol className="space-y-3">
              {documents.map((doc, index) => (
                <li
                  key={doc.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-gray-200 bg-gray-50 p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-gray-500 w-5 shrink-0">
                        {index + 1}.
                      </span>
                      <FileText className="h-4 w-4 text-blue-600 shrink-0" />
                      <p className="font-medium text-sm text-gray-900">{displayTitle(doc)}</p>
                      <span className="text-xs font-medium text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full">
                        {ABOUT_ME_SOURCE_LABELS[doc.source_type as AboutMeSourceType] ||
                          doc.source_type}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-gray-700">
                      File: <span className="font-medium">{doc.file_name}</span>
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      {doc.word_count} words · saved {new Date(doc.created_at).toLocaleString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(doc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 bg-white text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {understanding && (
        <div className="fixed bottom-0 inset-x-0 z-40 border-t border-indigo-200 bg-white/95 backdrop-blur-sm">
          <div className="container mx-auto max-w-4xl px-6 py-3">
            <div className="flex items-center justify-between gap-3 mb-1">
              <p className="text-sm font-semibold text-gray-900">
                Advisor understanding · {understanding.label} · {Math.round(understanding.score)}%
              </p>
              {understanding.weeklyStreak > 0 && (
                <p className="text-xs text-indigo-700">{understanding.weeklyStreak}-week rhythm</p>
              )}
            </div>
            <div className="h-2.5 rounded-full bg-gray-200 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  understanding.level === 'deep'
                    ? 'bg-emerald-600'
                    : understanding.level === 'advanced'
                      ? 'bg-indigo-600'
                      : understanding.level === 'basic'
                        ? 'bg-blue-500'
                        : 'bg-slate-400'
                }`}
                style={{ width: `${Math.min(100, Math.max(2, understanding.score))}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-gray-600">{understanding.nextAction}</p>
            <p className="mt-0.5 text-[11px] text-gray-400">
              50% basic · 75% advanced · 90% deep — files, stacks, Advisor chats, and weekly rhythm,
              aimed at your goals and wellness.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
