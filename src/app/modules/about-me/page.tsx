'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, FileText, Loader2, Plus, Trash2, Upload, User } from 'lucide-react'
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

export default function AboutMeModulePage() {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(true)
  const [documents, setDocuments] = useState<DocumentRow[]>([])
  const [totalWords, setTotalWords] = useState(0)
  const [sourceType, setSourceType] = useState<AboutMeSourceType>('writing')
  const [title, setTitle] = useState('')
  const [pasteText, setPasteText] = useState('')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/about-me/documents', { cache: 'no-store' })
      const json = await res.json()
      if (res.ok) {
        setDocuments(json.documents ?? [])
        setTotalWords(json.totalWords ?? 0)
      }
    } catch (e) {
      console.error('Failed to load About Me documents', e)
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
      setSuccess('Saved to About Me. The Advisor can use this the next time you chat.')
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
      setSuccess('Saved to About Me. The Advisor can use this the next time you chat.')
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (doc: DocumentRow) => {
    if (!confirm(`Remove “${doc.title || doc.file_name}” from About Me?`)) return
    const res = await fetch(`/api/about-me/documents?id=${doc.id}`, { method: 'DELETE' })
    if (res.ok) await load()
  }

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

      <div className="container mx-auto px-6 py-8 space-y-6 max-w-4xl">
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <p className="text-sm text-gray-700">
            About Me is your life archive — not a writing-style trainer. Use{' '}
            <Link href="/modules/write-in-my-voice" className="text-blue-600 hover:underline">
              Write In My Voice
            </Link>{' '}
            for tone. What you save here is retrieved when the Advisor answers questions about who
            you are, your history, or what matters to you. You can delete anything at any time.
          </p>
          <p className="mt-3 text-xs text-gray-500">
            {documents.length} document{documents.length === 1 ? '' : 's'} · {totalWords} words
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
          <h2 className="font-semibold text-gray-900 mb-4">Your About Me archive</h2>
          {loading ? (
            <p className="text-sm text-gray-600">Loading…</p>
          ) : documents.length === 0 ? (
            <p className="text-sm text-gray-600">
              Nothing saved yet. Add a few pieces of your life so the Advisor has more than this
              week’s tasks to go on.
            </p>
          ) : (
            <ul className="space-y-3">
              {documents.map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-gray-200 bg-gray-50 p-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <FileText className="h-4 w-4 text-blue-600" />
                      <p className="font-medium text-sm text-gray-900">
                        {doc.title || doc.file_name}
                      </p>
                      <span className="text-xs font-medium text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full">
                        {ABOUT_ME_SOURCE_LABELS[doc.source_type as AboutMeSourceType] ||
                          doc.source_type}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      {doc.word_count} words · {new Date(doc.created_at).toLocaleString()}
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
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
