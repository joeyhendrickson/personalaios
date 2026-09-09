'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Loader2,
  Sparkles,
  CalendarRange,
  Target,
  Inbox,
  Clock,
  MapPin,
  ExternalLink,
  Trash2,
} from 'lucide-react'

type DetailPayload = {
  relationship: Record<string, unknown> & {
    id: string
    name: string
    notes?: string | null
    zip_code?: string | null
    profession?: string | null
    years_known?: number | null
    interests?: string | null
    vision?: string | null
    habits?: string | null
  }
  notes?: { id: string; body: string; is_pinned: boolean; created_at: string }[]
  contactHistory?: {
    id: string
    contact_type: string
    sentiment: string | null
    created_at: string
  }[]
  photos?: { id: string; description?: string | null; source?: string }[]
  documents?: { id: string; file_name: string; kind: string; signed_url?: string | null }[]
  messageScreenshots?: {
    id: string
    caption_notes?: string | null
    ai_thread_summary?: string | null
    created_at: string
    signed_url?: string | null
    mime_type?: string | null
    file_name?: string | null
  }[]
  partial?: boolean
  errors?: string[]
}

type SuggestedEvent = {
  externalId: string
  title: string
  description?: string
  startAt?: string
  whenText?: string
  url?: string
  venueName?: string
  address?: string
  raw?: { thumbnail?: string; image?: string }
}

type RankedEvent = {
  index: number
  score: number
  reason: string
  event: SuggestedEvent
}

type EventsResult = {
  zip_code?: string
  source?: string
  cached?: boolean
  events?: SuggestedEvent[]
  ranked?: RankedEvent[]
  note?: string
  error?: string
  hint?: string
}

type DisplayEvent = { index: number; score?: number; reason?: string; event: SuggestedEvent }

export default function RelationshipDetailPage() {
  const params = useParams()
  const router = useRouter()
  const id = params.relationshipId as string
  const [data, setData] = useState<DetailPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [tab, setTab] = useState<'context' | 'events' | 'alignment' | 'messages'>('context')

  const [name, setName] = useState('')
  const [profession, setProfession] = useState('')
  const [yearsKnown, setYearsKnown] = useState('')
  const [interests, setInterests] = useState('')
  const [vision, setVision] = useState('')
  const [habits, setHabits] = useState('')
  const [zipCode, setZipCode] = useState('')
  const [notes, setNotes] = useState('')

  const [eventsLoading, setEventsLoading] = useState(false)
  const [eventsResult, setEventsResult] = useState<EventsResult | null>(null)

  const [alignLoading, setAlignLoading] = useState(false)
  const [alignResult, setAlignResult] = useState<unknown>(null)

  const [msgLoading, setMsgLoading] = useState(false)
  const [msgOut, setMsgOut] = useState('')

  const [shotList, setShotList] = useState<
    {
      id: string
      signed_url?: string | null
      caption_notes?: string | null
      ai_thread_summary?: string | null
      mime_type?: string | null
      file_name?: string | null
    }[]
  >([])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await fetch(`/api/relationship-manager/relationships/${id}/detail`)
      const j = (await r.json()) as DetailPayload
      setData(j)
      if (j.relationship) {
        setName(String(j.relationship.name ?? ''))
        setProfession(String(j.relationship.profession ?? ''))
        setYearsKnown(j.relationship.years_known != null ? String(j.relationship.years_known) : '')
        setInterests(String(j.relationship.interests ?? ''))
        setVision(String(j.relationship.vision ?? ''))
        setHabits(String(j.relationship.habits ?? ''))
        setZipCode(String(j.relationship.zip_code ?? ''))
        setNotes(String(j.relationship.notes ?? ''))
      }
      setShotList(
        (j.messageScreenshots ?? []).map((s) => ({
          id: s.id,
          signed_url: s.signed_url ?? null,
          caption_notes: s.caption_notes,
          ai_thread_summary: s.ai_thread_summary,
          mime_type: s.mime_type ?? null,
          file_name: s.file_name ?? null,
        }))
      )
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    if (!id) return
    void load()
  }, [id, load])

  const saveProfile = async () => {
    setSaving(true)
    try {
      const rawY = yearsKnown.trim()
      const yearsNum = rawY === '' ? null : Number(rawY)
      const res = await fetch(`/api/relationship-manager/relationships/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim() || undefined,
          profession: profession || null,
          years_known: yearsNum != null && Number.isFinite(yearsNum) ? yearsNum : null,
          interests: interests || null,
          vision: vision || null,
          habits: habits || null,
          zip_code: zipCode || null,
          notes: notes || null,
        }),
      })
      if (res.ok) await load()
    } finally {
      setSaving(false)
    }
  }

  const deleteRelationship = async () => {
    if (
      !confirm(
        `Delete ${name || 'this relationship'}? This removes them from your Relationship Manager list.`
      )
    ) {
      return
    }
    setDeleting(true)
    try {
      const res = await fetch(`/api/relationship-manager/relationships/${id}`, {
        method: 'DELETE',
      })
      if (res.ok) {
        router.push('/modules/relationship-manager')
      }
    } finally {
      setDeleting(false)
    }
  }

  const uploadPhoto = async (file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    await fetch(`/api/relationship-manager/relationships/${id}/photos`, {
      method: 'POST',
      body: fd,
    })
    await load()
  }

  const uploadDoc = async (file: File, kind: string) => {
    const fd = new FormData()
    fd.append('file', file)
    fd.append('kind', kind)
    await fetch(`/api/relationship-manager/relationships/${id}/documents`, {
      method: 'POST',
      body: fd,
    })
    await load()
  }

  const uploadShot = async (file: File, caption: string) => {
    const fd = new FormData()
    fd.append('file', file)
    if (caption) fd.append('caption_notes', caption)
    await fetch(`/api/relationship-manager/relationships/${id}/message-screenshots`, {
      method: 'POST',
      body: fd,
    })
    await load()
  }

  const runEvents = async () => {
    setEventsLoading(true)
    try {
      const res = await fetch(`/api/relationship-manager/relationships/${id}/suggest-events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ zip_code: zipCode || undefined }),
      })
      setEventsResult(await res.json())
    } finally {
      setEventsLoading(false)
    }
  }

  const runAlignment = async () => {
    setAlignLoading(true)
    try {
      const res = await fetch(`/api/relationship-manager/relationships/${id}/alignment-insights`, {
        method: 'POST',
      })
      setAlignResult(await res.json())
    } finally {
      setAlignLoading(false)
    }
  }

  const runFramework = async () => {
    setMsgLoading(true)
    try {
      const res = await fetch('/api/relationship-manager/generate-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relationshipId: id, mode: 'framework' }),
      })
      const j = await res.json()
      setMsgOut(JSON.stringify(j.framework ?? j, null, 2))
    } finally {
      setMsgLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading…
      </div>
    )
  }

  if (!data?.relationship) {
    return (
      <div className="p-8">
        <p className="text-destructive">Not found</p>
        <Link href="/modules/relationship-manager" className="mt-4 inline-block text-sm underline">
          Back
        </Link>
      </div>
    )
  }

  const tabBtn = (k: typeof tab, label: string) => (
    <button
      type="button"
      key={k}
      onClick={() => setTab(k)}
      className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
        tab === k
          ? 'bg-primary text-primary-foreground'
          : 'bg-muted text-muted-foreground hover:bg-muted/80'
      }`}
    >
      {label}
    </button>
  )

  return (
    <div className="mx-auto max-w-4xl p-6">
      <Link
        href="/modules/relationship-manager"
        className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        All relationships
      </Link>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Name
          </label>
          <input
            className="w-full max-w-md rounded-md border border-input bg-background px-3 py-2 text-2xl font-semibold"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Relationship name"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tabBtn('context', 'Context')}
          {tabBtn('events', 'Local events')}
          {tabBtn('alignment', 'Goals & deals')}
          {tabBtn('messages', 'Message ideas')}
          <Link
            href={`/modules/relationship-manager/${id}/mailbox`}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted/60"
          >
            <Inbox className="h-4 w-4" />
            Add contact data
          </Link>
          <button
            type="button"
            onClick={() => void deleteRelationship()}
            disabled={deleting}
            className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
      {data.partial && (
        <p className="mb-4 text-xs text-amber-600">
          Partial data — apply migrations (038, 042) if tables are missing:{' '}
          {data.errors?.join('; ')}
        </p>
      )}

      {tab === 'context' && (
        <div className="grid gap-8 md:grid-cols-2">
          <section className="space-y-4 rounded-lg border border-border bg-card p-4">
            <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
              Profile & context
            </h2>
            <div>
              <label className="text-xs text-muted-foreground">Profession</label>
              <input
                className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm"
                value={profession}
                onChange={(e) => setProfession(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Years known</label>
              <input
                type="number"
                min={0}
                step={0.5}
                className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm"
                value={yearsKnown}
                onChange={(e) => setYearsKnown(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Zip / locale (for events)</label>
              <input
                className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm"
                value={zipCode}
                onChange={(e) => setZipCode(e.target.value)}
                placeholder="e.g. 94103"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Interests</label>
              <textarea
                className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm"
                rows={3}
                value={interests}
                onChange={(e) => setInterests(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Their vision / goals</label>
              <textarea
                className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm"
                rows={3}
                value={vision}
                onChange={(e) => setVision(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Habits & style</label>
              <textarea
                className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm"
                rows={2}
                value={habits}
                onChange={(e) => setHabits(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">General notes</label>
              <textarea
                className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveProfile()}
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save profile'}
            </button>
          </section>

          <div className="space-y-6">
            <section className="rounded-lg border border-border bg-card p-4">
              <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-muted-foreground">
                Photos
              </h2>
              <label className="mb-3 inline-flex cursor-pointer items-center rounded-md bg-secondary px-3 py-2 text-sm font-medium">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,application/zip,.zip"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void uploadPhoto(f)
                    e.target.value = ''
                  }}
                />
                Upload photo
              </label>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {(data.photos ?? []).length === 0 && <li>No photos yet.</li>}
                {(data.photos ?? []).map((p) => (
                  <li key={p.id} className="rounded border border-border p-2">
                    {(p.description || 'Photo') + (p.source ? ` (${p.source})` : '')}
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-lg border border-border bg-card p-4">
              <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-muted-foreground">
                Documents
              </h2>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <select
                  id="doc-kind"
                  className="rounded border border-input bg-background px-2 py-1 text-sm"
                >
                  <option value="project_plan">Project plan</option>
                  <option value="agreement">Agreement</option>
                  <option value="email_export">Email export</option>
                  <option value="other">Other</option>
                </select>
                <label className="inline-flex cursor-pointer items-center rounded-md bg-secondary px-3 py-2 text-sm font-medium">
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      const sel = document.getElementById('doc-kind') as HTMLSelectElement
                      if (f) void uploadDoc(f, sel?.value || 'other')
                      e.target.value = ''
                    }}
                  />
                  Upload
                </label>
              </div>
              <p className="mb-2 text-xs text-muted-foreground">
                Plain text and email exports can be summarized automatically; PDFs are stored for
                now.
              </p>
              <ul className="space-y-2 text-sm">
                {(data.documents ?? []).map((d) => (
                  <li
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-border p-2"
                  >
                    <span>
                      [{d.kind}] {d.file_name}
                    </span>
                    {d.signed_url && (
                      <a
                        href={d.signed_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-primary underline"
                      >
                        Download
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-lg border border-border bg-card p-4">
              <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-muted-foreground">
                Message screenshots
              </h2>
              <p className="mb-2 text-xs text-muted-foreground">
                Upload screenshots showing timestamps; we summarize threads for timeline context.
              </p>
              <label className="mb-2 inline-flex cursor-pointer items-center rounded-md bg-secondary px-3 py-2 text-sm font-medium">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void uploadShot(f, '')
                    e.target.value = ''
                  }}
                />
                Upload screenshot
              </label>
              <ul className="space-y-3 text-sm">
                {shotList.map((s) => (
                  <li key={s.id} className="rounded border border-border p-2">
                    {s.signed_url && (
                      <a
                        href={s.signed_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mb-1 block text-xs text-primary underline"
                      >
                        View {s.mime_type === 'application/pdf' ? 'PDF' : 'image'}
                      </a>
                    )}
                    {s.caption_notes && (
                      <div className="text-xs text-muted-foreground">Note: {s.caption_notes}</div>
                    )}
                    <div className="mt-1 whitespace-pre-wrap text-xs">
                      {s.ai_thread_summary || '—'}
                    </div>
                  </li>
                ))}
                {shotList.length === 0 && <li className="text-muted-foreground">None yet.</li>}
              </ul>
            </section>
          </div>
        </div>
      )}

      {tab === 'events' && (
        <section className="rounded-lg border border-border bg-card p-6">
          <div className="mb-4 flex items-center gap-2">
            <CalendarRange className="h-5 w-5" />
            <h2 className="text-lg font-medium">Event suggestions</h2>
          </div>
          <p className="mb-4 text-sm text-muted-foreground">
            Based on the context of your relationship, get event recommendations that will help you
            reach out and connect with them.
          </p>
          <button
            type="button"
            disabled={eventsLoading}
            onClick={() => void runEvents()}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {eventsLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            Suggest events
          </button>
          {eventsResult != null &&
            (() => {
              if (eventsResult.error) {
                return (
                  <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    <p className="font-medium">{eventsResult.error}</p>
                    {eventsResult.hint && <p className="mt-1 text-red-600">{eventsResult.hint}</p>}
                  </div>
                )
              }

              const list: DisplayEvent[] =
                eventsResult.ranked && eventsResult.ranked.length > 0
                  ? eventsResult.ranked
                  : (eventsResult.events ?? []).map((event, i) => ({ index: i + 1, event }))

              if (list.length === 0) {
                return (
                  <p className="mt-4 text-sm text-muted-foreground">
                    {eventsResult.note ||
                      'No events found. Try adding a zip code or broader interests under Context.'}
                  </p>
                )
              }

              return (
                <div className="mt-4 space-y-3">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    {eventsResult.zip_code && <span>Near {eventsResult.zip_code}</span>}
                    {eventsResult.cached && (
                      <span className="rounded-full bg-muted px-2 py-0.5">Cached</span>
                    )}
                  </div>
                  <div className="grid gap-3">
                    {list.map((r) => {
                      const ev = r.event
                      const img = ev.raw?.image || ev.raw?.thumbnail
                      const where = ev.venueName || ev.address
                      return (
                        <div
                          key={ev.externalId}
                          className="flex gap-3 rounded-lg border border-border bg-background p-3"
                        >
                          {img && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={img}
                              alt=""
                              className="h-20 w-20 shrink-0 rounded-md object-cover"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="font-medium leading-snug break-words">{ev.title}</h3>
                              {typeof r.score === 'number' && (
                                <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                                  {r.score}
                                </span>
                              )}
                            </div>
                            {ev.whenText && (
                              <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                                <Clock className="h-3.5 w-3.5 shrink-0" />
                                <span className="break-words">{ev.whenText}</span>
                              </p>
                            )}
                            {where && (
                              <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                                <MapPin className="h-3.5 w-3.5 shrink-0" />
                                <span className="break-words">{where}</span>
                              </p>
                            )}
                            {r.reason && (
                              <p className="mt-2 text-sm text-foreground/80">{r.reason}</p>
                            )}
                            {ev.url && (
                              <a
                                href={ev.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                              >
                                View event <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })()}
        </section>
      )}

      {tab === 'alignment' && (
        <section className="rounded-lg border border-border bg-card p-6">
          <div className="mb-4 flex items-center gap-2">
            <Target className="h-5 w-5" />
            <h2 className="text-lg font-medium">Alignment to your goals</h2>
          </div>
          <p className="mb-4 text-sm text-muted-foreground">
            Considers this relationship to your active goals, weekly projects, and priorities.
          </p>
          <button
            type="button"
            disabled={alignLoading}
            onClick={() => void runAlignment()}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {alignLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            Analyze alignment
          </button>
          {alignResult != null && (
            <pre className="mt-4 max-h-[480px] overflow-auto rounded-md bg-muted p-3 text-xs">
              {JSON.stringify(alignResult, null, 2)}
            </pre>
          )}
        </section>
      )}

      {tab === 'messages' && (
        <section className="rounded-lg border border-border bg-card p-6">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles className="h-5 w-5" />
            <h2 className="text-lg font-medium">Message framework</h2>
          </div>
          <p className="mb-4 text-sm text-muted-foreground">
            Social invites, distinctive check-ins, shareable topics, and strategy questions —
            grounded in context you uploaded.
          </p>
          <button
            type="button"
            disabled={msgLoading}
            onClick={() => void runFramework()}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {msgLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            Generate framework pack
          </button>
          {msgOut && (
            <pre className="mt-4 max-h-[520px] overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">
              {msgOut}
            </pre>
          )}
        </section>
      )}

      {tab === 'context' && (
        <section className="mt-8 rounded-lg border border-border bg-card p-4">
          <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-muted-foreground">
            Timeline notes & interactions
          </h2>
          <div className="grid gap-6 md:grid-cols-2">
            <ul className="space-y-2 text-sm">
              {(data.notes ?? []).map((n) => (
                <li key={n.id} className="rounded-md border border-border p-3">
                  {n.is_pinned && <span className="mr-2 text-xs text-primary">Pinned</span>}
                  {n.body}
                </li>
              ))}
              {(data.notes ?? []).length === 0 && (
                <li className="text-muted-foreground">No notes yet.</li>
              )}
            </ul>
            <ul className="space-y-2 text-sm">
              {(data.contactHistory ?? []).map((h) => (
                <li key={h.id} className="rounded-md border border-border p-3">
                  <span className="font-medium">{h.contact_type}</span>
                  <div className="text-xs text-muted-foreground">{h.created_at}</div>
                </li>
              ))}
              {(data.contactHistory ?? []).length === 0 && (
                <li className="text-muted-foreground">No history yet.</li>
              )}
            </ul>
          </div>
        </section>
      )}
    </div>
  )
}
