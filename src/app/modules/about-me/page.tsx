'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, FileText, Loader2, Plus, Sparkles, Trash2, Upload } from 'lucide-react'
import {
  ABOUT_ME_SOURCE_LABELS,
  ABOUT_ME_SOURCE_TYPES,
  type AboutMeSourceType,
} from '@/lib/about-me/constants'
import { AboutMeCrest, AboutMePanel } from '@/components/about-me/gold-ornament'
import { UnderstandingMeter } from '@/components/about-me/understanding-meter'
import type { UnderstandingSnapshot } from '@/lib/about-me/understanding'
import { LIFESTACKS_NORTH_STAR_USER } from '@/lib/product/north-star'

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
    <div className="about-me-stage">
      <header className="about-me-header border-b border-[rgba(212,175,55,0.28)] bg-black/40 backdrop-blur-md">
        <div className="container mx-auto max-w-5xl px-5 py-6 sm:px-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <Link href="/modules" className="about-me-btn-ghost w-fit">
              <ArrowLeft className="h-4 w-4" />
              Stacks
            </Link>
            <div className="flex items-center gap-4 min-w-0">
              <AboutMeCrest className="h-16 w-16 shrink-0 drop-shadow-[0_0_18px_rgba(224,188,85,0.28)]" />
              <div className="min-w-0">
                <p className="about-me-kicker">Life archive</p>
                <h1 className="about-me-display about-me-gold-text text-3xl font-semibold sm:text-4xl">
                  About Me
                </h1>
                <p className="mt-1 max-w-xl text-sm text-[#d8c896]">
                  A private folio of writings, resumes, and life notes so the Advisor can coach the
                  real you — not this week’s task list.
                </p>
              </div>
            </div>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Files', String(documents.length)],
              ['Words', totalWords.toLocaleString()],
              [
                'Confidence',
                typeof profile?.personality_confidence === 'number'
                  ? `${Math.round(profile.personality_confidence * 100)}%`
                  : '—',
              ],
              ['Matches', `${profile?.confirmed_interaction_count ?? 0}/10`],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-lg border border-[rgba(212,175,55,0.28)] bg-black/35 px-3 py-2"
              >
                <dt className="about-me-kicker">{label}</dt>
                <dd className="about-me-display mt-1 text-xl text-[#f6e7a3]">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <div className="container mx-auto max-w-5xl space-y-6 px-5 py-8 sm:px-6 pb-40">
        <AboutMePanel featured>
          <p className="about-me-kicker">Why this stack exists</p>
          <p className="mt-2 text-sm leading-relaxed text-[#f4ead0]">
            About Me is your life archive — not a writing-style trainer. Use{' '}
            <Link
              href="/modules/write-in-my-voice"
              className="text-[#f6e7a3] underline decoration-[#c9a227]/70 underline-offset-4 hover:text-white"
            >
              Write In My Voice
            </Link>{' '}
            for tone. What you save here is stored in your account, indexed for the Advisor, and
            still here when you leave and come back. You do not need to reupload it.{' '}
            {LIFESTACKS_NORTH_STAR_USER} This archive is a means to that, not a collection of
            labels.
          </p>
        </AboutMePanel>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-400/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-100"
          >
            {error}
          </div>
        )}
        {success && (
          <div
            role="status"
            className="rounded-lg border border-[rgba(212,175,55,0.45)] bg-[#1a160e] px-4 py-3 text-sm text-[#f6e7a3]"
          >
            {success}
          </div>
        )}

        <AboutMePanel featured className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="about-me-kicker">The reading</p>
              <h2 className="about-me-display mt-1 text-2xl text-[#f6e7a3]">Personality summary</h2>
              <p className="mt-1 max-w-xl text-sm text-[#d8c896]">
                Generate a saved reading from your files — including a possible zodiac sign if a
                birthdate or astrological sign appears.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGeneratePersonality}
              disabled={generating || documents.length === 0}
              className="about-me-btn-gold"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {profile ? 'Regenerate reading' : 'Generate reading'}
            </button>
          </div>

          {profile ? (
            <div className="space-y-3 rounded-lg border border-[rgba(212,175,55,0.28)] bg-black/35 p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#d8c896]">
                <span className="about-me-chip">
                  {profile.zodiac_display
                    ? `${profile.zodiac_display} · ${zodiacLabel}`
                    : `Zodiac ${zodiacLabel}`}
                </span>
                <span>
                  Saved {new Date(profile.last_generated_at).toLocaleString()} · based on{' '}
                  {profile.document_count} file{profile.document_count === 1 ? '' : 's'}
                </span>
              </div>
              {profile.zodiac_notes && (
                <p className="text-sm text-[#f4ead0]">{profile.zodiac_notes}</p>
              )}
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#f4ead0]">
                {profile.personality_summary}
              </div>
              {profile.traits.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {profile.traits.map((trait) => (
                    <li key={trait} className="about-me-chip">
                      {trait}
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-[#b7a56a]">
                Zodiac notes use traditional / popular associations only when a sign can be read
                from your documents. They are not a diagnosis.
              </p>
              {typeof profile.personality_confidence === 'number' && (
                <p className="text-xs text-[#f0d78c]">
                  Profile confidence: {Math.round(profile.personality_confidence * 100)}%. The
                  Advisor starts confirming this reading in chat at 90%.
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-[#d8c896]">
              {documents.length === 0
                ? 'Save a file first, then generate a personality summary. The summary is stored so you do not have to recreate it.'
                : 'No summary yet. Generate one from the files already saved to your account.'}
            </p>
          )}
        </AboutMePanel>

        {profile && (profile.attributes?.length || 0) > 0 && (
          <AboutMePanel className="space-y-3">
            <p className="about-me-kicker">The pattern</p>
            <h2 className="about-me-display text-2xl text-[#f6e7a3]">Attributes</h2>
            <p className="text-sm text-[#d8c896]">
              Recurring patterns in your files, named so the Advisor can keep using the same
              personality assumptions.
            </p>
            <ul className="space-y-2">
              {profile.attributes!.map((attr) => (
                <li
                  key={attr.name}
                  className="rounded-lg border border-[rgba(212,175,55,0.22)] bg-black/30 px-3 py-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium capitalize text-[#f6e7a3]">
                      {attr.name}
                    </span>
                    {attr.category && <span className="about-me-chip">{attr.category}</span>}
                    {typeof attr.confidence === 'number' && (
                      <span className="text-xs text-[#b7a56a]">
                        {Math.round(attr.confidence * 100)}%
                      </span>
                    )}
                  </div>
                  {attr.assumption && (
                    <p className="mt-1 text-sm text-[#f4ead0]">{attr.assumption}</p>
                  )}
                  {attr.evidence && <p className="mt-1 text-xs text-[#b7a56a]">{attr.evidence}</p>}
                </li>
              ))}
            </ul>
          </AboutMePanel>
        )}

        <AboutMePanel className="space-y-3">
          <p className="about-me-kicker">The unlock</p>
          <h2 className="about-me-display text-2xl text-[#f6e7a3]">Myers-Briggs and taste</h2>
          <p className="text-sm text-[#d8c896]">
            When the personality reading is at least 90% confident, the Advisor tests those
            assumptions in conversation. After 10 matching chats — and not before — About Me
            estimates a Myers-Briggs type plus 3 books, 3 movies, and 5 songs.
          </p>
          <p className="text-sm text-[#f4ead0]">
            Matching conversations: {profile?.confirmed_interaction_count ?? 0} / 10
            {typeof profile?.personality_confidence === 'number'
              ? ` · profile ${Math.round(profile.personality_confidence * 100)}%`
              : ''}
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-black/60 ring-1 ring-[rgba(212,175,55,0.25)]">
            <div
              className="h-full bg-gradient-to-r from-[#8a6a12] via-[#e0bc55] to-[#f6e7a3]"
              style={{
                width: `${Math.min(100, ((profile?.confirmed_interaction_count ?? 0) / 10) * 100)}%`,
              }}
            />
          </div>
          {understanding?.myersBriggsUnlocked && profile?.myers_briggs ? (
            <div className="space-y-2 rounded-lg border border-[rgba(212,175,55,0.4)] bg-black/40 p-4">
              <p className="about-me-display text-2xl about-me-gold-text">{profile.myers_briggs}</p>
              {profile.myers_briggs_rationale && (
                <p className="text-sm text-[#f4ead0]">{profile.myers_briggs_rationale}</p>
              )}
              <p className="text-xs text-[#b7a56a]">
                An assumption after confirmed conversations — not a formal test.
              </p>
            </div>
          ) : (
            <p className="text-sm text-[#d8c896]">
              Myers-Briggs stays locked until the Advisor confirms 10 aligned conversations and the
              profile is high-confidence.
            </p>
          )}
          {understanding?.recommendationsUnlocked && profile?.recommendations ? (
            <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-3">
              <div>
                <h3 className="about-me-kicker mb-2">Books</h3>
                <ul className="space-y-2">
                  {(profile.recommendations.books ?? []).map((book) => (
                    <li key={book.title} className="text-sm text-[#f4ead0]">
                      <span className="font-medium text-[#f6e7a3]">{book.title}</span>
                      {book.author ? ` — ${book.author}` : ''}
                      {book.why ? (
                        <span className="block text-xs text-[#b7a56a]">{book.why}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="about-me-kicker mb-2">Movies</h3>
                <ul className="space-y-2">
                  {(profile.recommendations.movies ?? []).map((movie) => (
                    <li key={movie.title} className="text-sm text-[#f4ead0]">
                      <span className="font-medium text-[#f6e7a3]">{movie.title}</span>
                      {movie.why ? (
                        <span className="block text-xs text-[#b7a56a]">{movie.why}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="about-me-kicker mb-2">Songs</h3>
                <ul className="space-y-2">
                  {(profile.recommendations.songs ?? []).map((song) => (
                    <li key={`${song.title}-${song.artist}`} className="text-sm text-[#f4ead0]">
                      <span className="font-medium text-[#f6e7a3]">{song.title}</span>
                      {song.artist ? ` — ${song.artist}` : ''}
                      {song.why ? (
                        <span className="block text-xs text-[#b7a56a]">{song.why}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#b7a56a]">
              Media picks unlock with Myers-Briggs after those 10 matching conversations and a
              sturdy archive.
            </p>
          )}
        </AboutMePanel>

        <AboutMePanel className="space-y-4">
          <p className="about-me-kicker">Add to the folio</p>
          <h2 className="about-me-display text-2xl text-[#f6e7a3]">Save a life file</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="text-sm font-medium text-[#f6e7a3]" htmlFor="about-me-source">
                Source
              </label>
              <select
                id="about-me-source"
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as AboutMeSourceType)}
                className="about-me-select mt-2"
              >
                {ABOUT_ME_SOURCE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {ABOUT_ME_SOURCE_LABELS[type]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-[#f6e7a3]" htmlFor="about-me-title">
                Title (optional)
              </label>
              <input
                id="about-me-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="about-me-input mt-2"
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
              className="about-me-btn-gold"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              Upload files
            </button>
            <p className="self-center text-xs text-[#b7a56a]">
              .txt, .md, .json, .csv, or .html · 5 MB each
            </p>
          </div>

          <div>
            <label className="text-sm font-medium text-[#f6e7a3]" htmlFor="about-me-paste">
              Or paste text
            </label>
            <textarea
              id="about-me-paste"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              rows={6}
              className="about-me-textarea mt-2"
              placeholder="Paste a blog post, bio, journal excerpt, or Facebook export text…"
            />
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={handlePasteSave}
                disabled={uploading}
                className="about-me-btn-ghost"
              >
                <Plus className="h-4 w-4" />
                Save pasted text
              </button>
            </div>
          </div>
        </AboutMePanel>

        <AboutMePanel>
          <p className="about-me-kicker">The folio</p>
          <h2 className="about-me-display mt-1 text-2xl text-[#f6e7a3]">Uploaded files</h2>
          <p className="mb-4 mt-1 text-sm text-[#d8c896]">
            Everything in this list is stored on your account. Leave the site and it will still be
            here.
          </p>
          {loading ? (
            <p className="text-sm text-[#d8c896]">Loading…</p>
          ) : documents.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[rgba(212,175,55,0.35)] bg-black/25 px-4 py-8 text-center">
              <FileText className="mx-auto h-8 w-8 text-[#e0bc55]" />
              <p className="mt-3 text-sm text-[#d8c896]">
                No files saved yet. Add a few pieces of your life so the Advisor has more than this
                week’s tasks to go on.
              </p>
            </div>
          ) : (
            <ol className="space-y-3">
              {documents.map((doc, index) => (
                <li
                  key={doc.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-[rgba(212,175,55,0.22)] bg-black/30 p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="about-me-display w-6 shrink-0 text-sm text-[#e0bc55]">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <FileText className="h-4 w-4 shrink-0 text-[#e0bc55]" />
                      <p className="text-sm font-medium text-[#f6e7a3]">{displayTitle(doc)}</p>
                      <span className="about-me-chip">
                        {ABOUT_ME_SOURCE_LABELS[doc.source_type as AboutMeSourceType] ||
                          doc.source_type}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[#d8c896]">
                      File: <span className="font-medium text-[#f4ead0]">{doc.file_name}</span>
                    </p>
                    <p className="mt-1 text-xs text-[#b7a56a]">
                      {doc.word_count} words · saved {new Date(doc.created_at).toLocaleString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(doc)}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-400/35 bg-rose-950/40 px-2.5 py-1.5 text-xs font-medium text-rose-100 hover:bg-rose-900/60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </li>
              ))}
            </ol>
          )}
        </AboutMePanel>
      </div>

      {understanding && <UnderstandingMeter understanding={understanding} />}
    </div>
  )
}
