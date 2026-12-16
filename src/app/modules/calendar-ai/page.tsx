'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  AlertTriangle,
  Edit3,
  Loader2,
  Link as LinkIcon,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AppShell } from '@/components/layout/app-shell'
import { GoogleCalendarAgenda } from '@/components/calendar/google-agenda'
import {
  assignWindowId,
  createDefaultWindow,
  findUnmatchedWindowItems,
  matchesTimeWindow,
  normalizePreferences,
  snapRecToWindow,
  type CalendarPreferences,
  type CalendarTimeWindow,
  type DayKey,
} from '@/lib/calendar/preferences'
import { localWeekRange, type GoogleCalendarEvent } from '@/lib/calendar/google-events'
import {
  firstOccurrenceFitsWindow,
  intervalsOverlap,
  MAX_CALENDAR_OCCURRENCES,
  previewCalendarBlocks,
  selectedCalendarBlocks,
  type CalendarEventPlan,
} from '@/lib/calendar/event-plan'

type Recommendation = {
  id: string
  source_type: 'task' | 'habit'
  title: string
  description: string
  weekday: string
  start_time: string
  duration_minutes: number
  recurrence: 'none' | 'daily' | 'weekly'
  window_id?: string | null
  selected?: boolean
  added?: boolean
  addedPlan?: CalendarEventPlan
}

type PreviewBlock = { id: string; plan: CalendarEventPlan; operationId: string }

function formatBlockTime(value: number | string, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'shortOffset',
  }).format(typeof value === 'string' ? new Date(value) : value)
}

type CalendarStatus = {
  configured: boolean
  connected: boolean
  status: 'connected' | 'needs_reauth' | null
  connected_email: string | null
  can_read_events?: boolean
  oauth?: {
    redirect_uri: string
    client_id_suffix: string | null
    uses_explicit_redirect_env: boolean
  } | null
}

type Preferences = CalendarPreferences

const DAYS: { key: DayKey; label: string }[] = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
]
function hourLabel(h: number): string {
  if (h === 0 || h === 24) return '12:00 AM'
  if (h === 12) return '12:00 PM'
  return h < 12 ? `${h}:00 AM` : `${h - 12}:00 PM`
}

function windowLabel(index: number, window: CalendarTimeWindow): string {
  return `Window ${index + 1} (${hourLabel(window.start_hour)} – ${hourLabel(window.end_hour)})`
}

function recBelongsToWindow(rec: Recommendation, window: CalendarTimeWindow): boolean {
  if (rec.window_id) return rec.window_id === window.id
  return matchesTimeWindow(rec.weekday, rec.start_time, window)
}

export default function LifestacksCalendarPage() {
  const [status, setStatus] = useState<CalendarStatus | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState('')
  const [connectMessage, setConnectMessage] = useState('')

  const [prefs, setPrefs] = useState<Preferences>(() => normalizePreferences(null))
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [prefsMessage, setPrefsMessage] = useState('')

  const [recs, setRecs] = useState<Recommendation[]>([])
  const [generating, setGenerating] = useState(false)
  const [recsMessage, setRecsMessage] = useState('')
  const [recsError, setRecsError] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [preview, setPreview] = useState<PreviewBlock[] | null>(null)
  const operationIds = useRef(new Map<string, string>())
  const addingRef = useRef(false)
  const previewHeading = useRef<HTMLHeadingElement>(null)
  const [weekAnchor, setWeekAnchor] = useState(() => new Date())
  const [googleEvents, setGoogleEvents] = useState<GoogleCalendarEvent[]>([])
  const [eventsLoading, setEventsLoading] = useState(false)
  const [eventsError, setEventsError] = useState('')
  const [eventsNeedReconnect, setEventsNeedReconnect] = useState(false)

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/calendar/status')
      if (res.ok) setStatus(await res.json())
    } catch {
      /* non-fatal */
    }
  }, [])

  const loadPrefs = useCallback(async () => {
    try {
      const res = await fetch('/api/calendar/preferences')
      if (res.ok) {
        const data = await res.json()
        if (data.preferences) setPrefs(normalizePreferences(data.preferences))
      }
    } catch {
      /* non-fatal */
    }
  }, [])

  const loadEvents = useCallback(
    async (anchor: Date) => {
      const { start, end } = localWeekRange(anchor)
      setEventsLoading(true)
      setEventsError('')
      try {
        const params = new URLSearchParams({
          from: start.toISOString(),
          to: end.toISOString(),
        })
        const res = await fetch(`/api/calendar/events?${params}`)
        const json = await res.json().catch(() => ({}))
        if (!res.ok) {
          setGoogleEvents([])
          setEventsError(json.error || 'Could not load Google Calendar events.')
          setEventsNeedReconnect(Boolean(json.needsReauth))
          if (json.needsReauth) await loadStatus()
          return
        }
        setEventsNeedReconnect(false)
        setGoogleEvents(Array.isArray(json.events) ? json.events : [])
      } catch {
        setGoogleEvents([])
        setEventsNeedReconnect(false)
        setEventsError('Could not load Google Calendar events.')
      } finally {
        setEventsLoading(false)
      }
    },
    [loadStatus]
  )

  useEffect(() => {
    void loadStatus()
    void loadPrefs()
  }, [loadStatus, loadPrefs])

  const previewOpen = preview !== null
  useEffect(() => {
    if (previewOpen) previewHeading.current?.focus()
  }, [previewOpen])

  useEffect(() => {
    if (status?.connected) {
      void loadEvents(weekAnchor)
      return
    }
    setGoogleEvents([])
    setEventsError('')
    setEventsNeedReconnect(false)
  }, [status?.connected, weekAnchor, loadEvents])

  // Handle redirect back from OAuth.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const flag = params.get('calendar')
    if (!flag) return
    if (flag === 'connected') {
      setConnectMessage('Google Calendar connected.')
      void loadStatus()
    } else if (flag === 'error') {
      const reason = params.get('reason') || 'unknown'
      setConnectError(
        reason === 'redirect_uri_mismatch' || reason === 'invalid_request'
          ? `Google OAuth failed (${reason}). Add the redirect URI shown below to your Google Cloud OAuth client, then try again.`
          : `Couldn't connect Google Calendar (${reason}).`
      )
    }
    params.delete('calendar')
    params.delete('reason')
    const cleaned = params.toString()
    window.history.replaceState(
      {},
      '',
      `${window.location.pathname}${cleaned ? `?${cleaned}` : ''}`
    )
  }, [loadStatus])

  const handleConnect = async () => {
    setConnecting(true)
    setConnectError('')
    try {
      const res = await fetch('/api/calendar/connect')
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json?.auth_url) {
        setConnectError(json?.error || 'Could not start Google Calendar connection.')
        setConnecting(false)
        return
      }
      window.location.href = json.auth_url
    } catch {
      setConnectError('Could not start Google Calendar connection.')
      setConnecting(false)
    }
  }

  const handleDisconnect = async () => {
    if (!confirm('Disconnect Google Calendar?')) return
    await fetch('/api/calendar/disconnect', { method: 'POST' })
    setConnectMessage('')
    setGoogleEvents([])
    await loadStatus()
  }

  const updateWindow = (windowId: string, patch: Partial<CalendarTimeWindow>) => {
    setPrefs((p) => ({
      ...p,
      windows: p.windows.map((w) => (w.id === windowId ? { ...w, ...patch } : w)),
    }))
  }

  const addWindow = () => {
    setPrefs((p) => ({
      ...p,
      windows: [...p.windows, createDefaultWindow()],
    }))
  }

  const removeWindow = (windowId: string) => {
    setPrefs((p) => {
      if (p.windows.length <= 1) return p
      return { ...p, windows: p.windows.filter((w) => w.id !== windowId) }
    })
  }

  const toggleDay = (windowId: string, key: DayKey) => {
    setPrefs((p) => ({
      ...p,
      windows: p.windows.map((w) => {
        if (w.id !== windowId) return w
        const selected = w.days.includes(key)
        const days = selected ? w.days.filter((d) => d !== key) : [...w.days, key]
        return { ...w, days: days.length ? days : w.days }
      }),
    }))
  }

  const savePrefs = async (): Promise<CalendarPreferences | null> => {
    setSavingPrefs(true)
    setPrefsMessage('')
    try {
      const res = await fetch('/api/calendar/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ windows: prefs.windows }),
      })
      const data = await res.json()
      if (res.ok && data.preferences) {
        const saved = normalizePreferences(data.preferences)
        setPrefs(saved)
        setPrefsMessage(
          `${saved.windows.length} time window${saved.windows.length === 1 ? '' : 's'} saved.`
        )
        return saved
      }
      setPrefsMessage(data.details || data.error || 'Could not save time windows.')
      return null
    } finally {
      setSavingPrefs(false)
    }
  }

  const generate = async () => {
    setGenerating(true)
    setRecsMessage('')
    setRecsError('')
    try {
      const saved = await savePrefs()
      if (!saved) {
        setRecsMessage('Save your time windows before generating recommendations.')
        return
      }

      const res = await fetch('/api/calendar/recommendations', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) {
        setRecsMessage(data.error || 'Failed to generate recommendations.')
        return
      }
      const list: Recommendation[] = (data.recommendations || []).map((r: Recommendation) => {
        const window =
          saved.windows.find((w) => w.id === r.window_id) ??
          saved.windows.find((w) => w.id === assignWindowId(r.weekday, r.start_time, saved.windows))
        return {
          ...r,
          ...(window ? snapRecToWindow(window, r) : {}),
          window_id: window?.id ?? null,
          selected: false,
          added: false,
        }
      })
      setEditingId(null)
      setRecs(list)
      if (list.length === 0) {
        setRecsMessage(data.message || 'No recommendations were generated.')
      } else {
        setRecsMessage(
          `${list.length} recommendation${list.length === 1 ? '' : 's'} ready. Select blocks to preview before adding them.`
        )
      }
    } catch {
      setRecsMessage('Failed to generate recommendations.')
    } finally {
      setGenerating(false)
    }
  }

  const assignRecWindow = (recId: string, windowId: string) => {
    const window = prefs.windows.find((w) => w.id === windowId)
    if (!window) return
    const snapped = snapRecToWindow(
      window,
      recs.find((r) => r.id === recId)
    )
    updateRec(recId, {
      window_id: windowId,
      weekday: snapped.weekday,
      start_time: snapped.start_time,
    })
  }

  const updateRec = (id: string, patch: Partial<Recommendation>) => {
    setRecs((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  const reviewSelected = () => {
    setRecsMessage('')
    setRecsError('')
    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
      const blocks = previewCalendarBlocks(recs, timeZone, new Date())
      if (!blocks.length) return
      for (const { id, plan } of blocks) {
        const rec = recs.find((item) => item.id === id)
        const window = prefs.windows.find((w) => w.id === rec?.window_id)
        if (!window || !firstOccurrenceFitsWindow(plan, window)) {
          setRecsError(
            `${plan.summary}: Edit this block so its first occurrence fits its assigned time window.`
          )
          return
        }
      }
      setPreview(
        blocks.map((block) => {
          const key = JSON.stringify(block)
          const operationId = operationIds.current.get(key) ?? crypto.randomUUID()
          operationIds.current.set(key, operationId)
          return { ...block, operationId }
        })
      )
    } catch (error) {
      setRecsError(error instanceof Error ? error.message : 'Could not prepare your preview.')
    }
  }

  const previewOverlap = preview?.some((block, index) =>
    preview
      .slice(0, index)
      .some((other) =>
        block.plan.occurrences.some((occurrence) =>
          other.plan.occurrences.some((interval) => intervalsOverlap(occurrence, interval))
        )
      )
  )

  const confirmPreview = async () => {
    if (!preview?.length || !status?.connected || previewOverlap || addingRef.current) return
    addingRef.current = true
    setAdding(true)
    setRecsMessage('')
    setRecsError('')
    const confirmed = new Set<string>()
    const failures: string[] = []
    try {
      for (const { id, plan, operationId } of preview) {
        try {
          const res = await fetch('/api/calendar/add-event', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              summary: plan.summary,
              description: plan.description,
              startDateTime: plan.startDateTime,
              endDateTime: plan.endDateTime,
              timeZone: plan.timeZone,
              recurrence: plan.recurrence,
              recurrenceCount: plan.recurrenceCount,
              operationId,
            }),
          })
          const result = await res.json().catch(() => ({}))
          if (res.ok && result.ok) {
            updateRec(id, { added: true, selected: false, addedPlan: plan })
            confirmed.add(id)
          } else {
            const when =
              typeof result.conflict?.startDateTime === 'string'
                ? ` (${formatBlockTime(result.conflict.startDateTime, plan.timeZone)})`
                : ''
            failures.push(
              `${plan.summary}: ${result.error || 'Could not confirm this block. Retry this preview.'}${when}`
            )
            if (result.needsReauth) {
              setEventsNeedReconnect(true)
              void loadStatus()
              break
            }
          }
        } catch {
          failures.push(
            `${plan.summary}: Could not confirm this block. Retry this preview to check whether it was added.`
          )
        }
      }
    } finally {
      const remaining = preview.filter(({ id }) => !confirmed.has(id))
      setPreview(remaining.length ? remaining : null)
      if (confirmed.size) {
        setRecsMessage(
          `${confirmed.size} block${confirmed.size === 1 ? '' : 's'} confirmed on Google Calendar.`
        )
        void loadEvents(weekAnchor)
      }
      if (failures.length) setRecsError(failures.join(' '))
      addingRef.current = false
      setAdding(false)
    }
  }

  const addedRecs = recs.filter((r) => r.added)
  const scheduledForWindow = (window: CalendarTimeWindow) =>
    recs.filter((r) => r.selected && !r.added && recBelongsToWindow(r, window))
  const addedForWindow = (window: CalendarTimeWindow) =>
    addedRecs.filter((r) => recBelongsToWindow(r, window))
  const unmatchedAdded = findUnmatchedWindowItems(addedRecs, prefs.windows)

  const renderAddedItem = (rec: Recommendation) => (
    <li
      key={rec.id}
      className="flex items-start gap-2 rounded-md bg-white/70 border border-green-100 px-3 py-2"
    >
      <Check className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-gray-900 text-sm">{rec.title}</span>
          <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-gray-200 text-gray-600">
            {rec.source_type}
          </span>
          {rec.recurrence !== 'none' && (
            <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">
              <Repeat className="h-3 w-3" />
              {rec.recurrence}
            </span>
          )}
        </div>
        <p className="text-xs text-gray-600 mt-0.5">
          {rec.addedPlan
            ? `${formatBlockTime(rec.addedPlan.startDateTime, rec.addedPlan.timeZone)} · ${rec.addedPlan.timeZone} · ${rec.addedPlan.recurrenceCount} occurrence(s)`
            : `${DAYS.find((d) => d.key === rec.weekday)?.label} · ${rec.start_time} · ${rec.duration_minutes} min`}
        </p>
      </div>
    </li>
  )

  const selectedCount = selectedCalendarBlocks(recs).length
  const pendingCount = recs.filter((r) => !r.added).length
  const recommendationFeedback = (
    <>
      {recsMessage && (
        <p className="mb-3 text-sm text-gray-600" role="status">
          {recsMessage}
        </p>
      )}
      {recsError && (
        <p className="mb-3 text-sm font-medium text-red-700" role="alert">
          {recsError}
        </p>
      )}
    </>
  )

  return (
    <AppShell active="calendar">
      <div className="min-h-screen bg-gray-50">
        <div className="bg-white border-b border-gray-200">
          <div className="container mx-auto px-6 py-6">
            <div className="flex items-center gap-4">
              <Link href="/modules">
                <Button variant="outline" size="sm">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Stacks
                </Button>
              </Link>
              <div>
                <h1 className="text-3xl font-bold text-gray-900 flex items-center">
                  <Calendar className="h-8 w-8 mr-3 text-blue-600" />
                  Lifestacks Calendar
                </h1>
                <p className="text-sm text-gray-600">
                  See your Google Calendar here, then let Lifestacks schedule tasks and habits into
                  it.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="container mx-auto px-6 py-8 max-w-3xl space-y-6">
          {/* Connection */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Google Calendar</h2>
            {status === null ? (
              <p className="text-sm text-gray-500 inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Checking calendar connection…
              </p>
            ) : status.configured === false ? (
              <div className="space-y-3 text-sm text-gray-700">
                <p className="text-amber-700 font-medium">
                  Google Calendar isn&apos;t configured on the server yet.
                </p>
                <p>
                  Yes — you need a Google Cloud OAuth client. Add these to{' '}
                  <code className="text-xs bg-gray-100 px-1 rounded">.env.local</code>, restart the
                  dev server, then try again:
                </p>
                <ul className="list-disc list-inside space-y-1 text-gray-600">
                  <li>
                    <code className="text-xs">GOOGLE_CLIENT_ID</code> and{' '}
                    <code className="text-xs">GOOGLE_CLIENT_SECRET</code> (or{' '}
                    <code className="text-xs">GOOGLE_CALENDAR_*</code> equivalents)
                  </li>
                  <li>
                    <code className="text-xs">NEXT_PUBLIC_SITE_URL</code> — e.g.{' '}
                    <code className="text-xs">http://localhost:3000</code>
                  </li>
                  <li>
                    In Google Cloud: enable <strong>Google Calendar API</strong>, configure OAuth
                    consent screen, and add redirect URI{' '}
                    <code className="text-xs break-all">
                      {typeof window !== 'undefined'
                        ? window.location.origin
                        : 'http://localhost:3000'}
                      /api/calendar/callback
                    </code>
                  </li>
                  <li>
                    Run Supabase migration{' '}
                    <code className="text-xs">065_create_calendar_integration.sql</code>
                  </li>
                </ul>
              </div>
            ) : status.connected ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-green-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Connected
                  </span>
                  {status.connected_email && (
                    <span className="text-xs text-gray-500">{status.connected_email}</span>
                  )}
                  <button
                    onClick={handleDisconnect}
                    disabled={adding}
                    className="text-sm text-gray-500 hover:text-red-600 ml-auto"
                  >
                    Disconnect
                  </button>
                </div>
                {(eventsNeedReconnect || status.can_read_events === false) && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-3">
                    <p className="text-sm text-amber-950">
                      Reconnect and allow calendar access to see your events and check for conflicts
                      before adding blocks.
                    </p>
                    <Button
                      onClick={handleConnect}
                      disabled={connecting || adding}
                      className="mt-3 bg-blue-600 hover:bg-blue-700 text-white"
                    >
                      {connecting ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <LinkIcon className="h-4 w-4 mr-2" />
                      )}
                      Reconnect Google Calendar
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {status.status === 'needs_reauth' && (
                  <p className="inline-flex items-center gap-1.5 text-sm text-amber-700">
                    <AlertTriangle className="h-4 w-4" /> Reconnect needed
                  </p>
                )}
                <p className="text-sm text-gray-600">
                  Sign in with Google so Lifestacks can show your events and add new ones to your
                  calendar.
                </p>
                {status.oauth?.redirect_uri && (
                  <div className="rounded-md bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 space-y-2">
                    <p className="font-medium">
                      If Google shows redirect_uri_mismatch, register this exact URI:
                    </p>
                    <code className="block break-all bg-white/80 px-2 py-1 rounded border border-amber-100">
                      {status.oauth.redirect_uri}
                    </code>
                    {status.oauth.client_id_suffix && (
                      <p className="text-amber-900">
                        OAuth client ID ends with:{' '}
                        <code className="bg-white/80 px-1 rounded">
                          {status.oauth.client_id_suffix}
                        </code>{' '}
                        (must match the client in Google Cloud → Credentials)
                      </p>
                    )}
                    {(() => {
                      const uri = status.oauth!.redirect_uri
                      const alt = uri.includes('://www.')
                        ? uri.replace('://www.', '://')
                        : uri.replace('://', '://www.')
                      if (alt === uri) return null
                      return (
                        <p className="text-amber-900">
                          If you use www, also add:{' '}
                          <code className="bg-white/80 px-1 rounded break-all">{alt}</code>
                        </p>
                      )
                    })()}
                  </div>
                )}
                <Button
                  onClick={handleConnect}
                  disabled={connecting}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {connecting ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <LinkIcon className="h-4 w-4 mr-2" />
                  )}
                  Connect Google Calendar
                </Button>
              </div>
            )}
            {connectMessage && <p className="mt-3 text-sm text-green-700">{connectMessage}</p>}
            {connectError && <p className="mt-3 text-sm text-red-600">{connectError}</p>}
          </div>

          {status?.connected && (
            <GoogleCalendarAgenda
              weekAnchor={weekAnchor}
              events={googleEvents}
              loading={eventsLoading}
              error={eventsError}
              needsReconnect={eventsNeedReconnect || status.can_read_events === false}
              reconnecting={connecting || adding}
              onReconnect={handleConnect}
              onPrevWeek={() =>
                setWeekAnchor((current) => {
                  const next = new Date(current)
                  next.setDate(next.getDate() - 7)
                  return next
                })
              }
              onNextWeek={() =>
                setWeekAnchor((current) => {
                  const next = new Date(current)
                  next.setDate(next.getDate() + 7)
                  return next
                })
              }
              onThisWeek={() => setWeekAnchor(new Date())}
              onRefresh={() => void loadEvents(weekAnchor)}
            />
          )}

          {/* Scheduling window */}
          <fieldset
            disabled={preview !== null}
            className="min-w-0 bg-white rounded-lg border border-gray-200 p-6"
          >
            <h2 className="text-lg font-semibold text-gray-900 mb-1">
              When can Lifestacks schedule items?
            </h2>
            <p className="text-sm text-gray-600 mb-4">
              Add one or more windows with allowed times and days. The AI will only schedule inside
              these windows.
            </p>
            <div className="space-y-4 mb-4">
              {prefs.windows.map((window, index) => (
                <div
                  key={window.id}
                  className="rounded-lg border border-gray-200 bg-gray-50 p-4 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-gray-900">Window {index + 1}</h3>
                    {prefs.windows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeWindow(window.id)}
                        className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block">
                      <span className="text-sm font-medium text-gray-700">Earliest time</span>
                      <select
                        value={window.start_hour}
                        onChange={(e) =>
                          updateWindow(window.id, { start_hour: parseInt(e.target.value, 10) })
                        }
                        className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                      >
                        {Array.from({ length: 20 }, (_, i) => i + 5).map((h) => (
                          <option key={h} value={h}>
                            {hourLabel(h)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-sm font-medium text-gray-700">Latest time</span>
                      <select
                        value={window.end_hour}
                        onChange={(e) =>
                          updateWindow(window.id, { end_hour: parseInt(e.target.value, 10) })
                        }
                        className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                      >
                        {Array.from({ length: 20 }, (_, i) => i + 5).map((h) => (
                          <option key={h} value={h}>
                            {hourLabel(h)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div>
                    <span className="text-sm font-medium text-gray-700 block mb-2">Days</span>
                    <div className="flex flex-wrap gap-2">
                      {DAYS.map((d) => {
                        const selected = window.days.includes(d.key)
                        return (
                          <button
                            key={d.key}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => toggleDay(window.id, d.key)}
                            className={`calendar-day-pill px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                              selected ? 'calendar-day-pill--active' : ''
                            }`}
                          >
                            {d.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  {scheduledForWindow(window).length > 0 && (
                    <div className="rounded-md border border-blue-200 bg-blue-50 p-3">
                      <p className="text-xs font-semibold text-blue-800 mb-2">
                        Selected for this window ({scheduledForWindow(window).length})
                      </p>
                      <ul className="space-y-2">
                        {scheduledForWindow(window).map((rec) => (
                          <li
                            key={rec.id}
                            className="text-sm text-gray-800 rounded-md bg-white/70 border border-blue-100 px-3 py-2"
                          >
                            <span className="font-medium">{rec.title}</span>
                            <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-gray-200 text-gray-600 ml-2">
                              {rec.source_type}
                            </span>
                            <p className="text-xs text-gray-600 mt-0.5">
                              {DAYS.find((d) => d.key === rec.weekday)?.label} · {rec.start_time} ·{' '}
                              {rec.duration_minutes} min
                            </p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {addedForWindow(window).length > 0 && (
                    <div className="rounded-md border border-green-200 bg-green-50 p-3">
                      <p className="text-xs font-semibold text-green-800 mb-2 flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Added to Google Calendar ({addedForWindow(window).length})
                      </p>
                      <ul className="space-y-2">{addedForWindow(window).map(renderAddedItem)}</ul>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {unmatchedAdded.length > 0 && (
              <div className="rounded-md border border-green-200 bg-green-50 p-4 mb-4">
                <p className="text-xs font-semibold text-green-800 mb-2 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Added outside saved windows ({unmatchedAdded.length})
                </p>
                <ul className="space-y-2">{unmatchedAdded.map(renderAddedItem)}</ul>
              </div>
            )}
            <Button type="button" onClick={addWindow} variant="outline" size="sm" className="mb-4">
              <Plus className="h-4 w-4 mr-2" />
              Add time window
            </Button>
            <div>
              <Button
                onClick={() => void savePrefs()}
                disabled={savingPrefs}
                variant="outline"
                size="sm"
              >
                {savingPrefs ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                Save windows
              </Button>
              {prefsMessage && (
                <p
                  className={`mt-2 text-sm ${prefsMessage.includes('saved') ? 'text-green-700' : 'text-red-600'}`}
                >
                  {prefsMessage}
                </p>
              )}
            </div>
          </fieldset>

          {/* Recommendations */}
          <fieldset
            disabled={preview !== null}
            className="min-w-0 bg-white rounded-lg border border-gray-200 p-6"
          >
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-gray-900 mb-3">Schedule Items</h2>
              <p className="text-sm text-gray-600 mb-3">
                Save your windows, generate recommendations, select items, assign each to a window,
                then review the exact dates before adding to Google Calendar.
              </p>
              <Button
                onClick={() => void generate()}
                disabled={generating || savingPrefs}
                className="bg-blue-600 hover:bg-blue-700 text-white"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4 mr-2" />
                )}
                {generating ? 'Generating…' : 'Generate recommendations'}
              </Button>
            </div>

            {!preview && recommendationFeedback}

            {recs.length > 0 && (
              <div className="space-y-3">
                {recs.map((rec) => {
                  const recWindow =
                    prefs.windows.find((w) => w.id === rec.window_id) ?? prefs.windows[0]
                  const dayOptions = DAYS.filter((d) => recWindow?.days.includes(d.key))

                  return (
                    <div
                      key={rec.id}
                      className={`rounded-lg border p-4 ${
                        rec.added ? 'border-green-200 bg-green-50' : 'border-gray-200 bg-gray-50'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${rec.title}`}
                          checked={!!rec.selected}
                          disabled={rec.added}
                          onChange={(e) => updateRec(rec.id, { selected: e.target.checked })}
                          className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600"
                        />
                        <div className="flex-1 min-w-0">
                          {editingId === rec.id ? (
                            <div className="space-y-2">
                              <input
                                value={rec.title}
                                onChange={(e) => updateRec(rec.id, { title: e.target.value })}
                                className="w-full border border-gray-300 rounded px-2 py-1 text-sm font-medium"
                              />
                              <textarea
                                value={rec.description}
                                onChange={(e) => updateRec(rec.id, { description: e.target.value })}
                                rows={2}
                                className="w-full border border-gray-300 rounded px-2 py-1 text-sm"
                              />
                              <div className="flex flex-wrap gap-2">
                                <select
                                  value={rec.window_id ?? recWindow?.id ?? ''}
                                  onChange={(e) => assignRecWindow(rec.id, e.target.value)}
                                  className="border border-gray-300 rounded px-2 py-1 text-sm"
                                >
                                  {prefs.windows.map((w, i) => (
                                    <option key={w.id} value={w.id}>
                                      {windowLabel(i, w)}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={rec.weekday}
                                  onChange={(e) => updateRec(rec.id, { weekday: e.target.value })}
                                  className="border border-gray-300 rounded px-2 py-1 text-sm"
                                >
                                  {dayOptions.map((d) => (
                                    <option key={d.key} value={d.key}>
                                      {d.label}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="time"
                                  value={rec.start_time}
                                  onChange={(e) =>
                                    updateRec(rec.id, { start_time: e.target.value })
                                  }
                                  className="border border-gray-300 rounded px-2 py-1 text-sm"
                                />
                                <select
                                  value={rec.duration_minutes}
                                  onChange={(e) =>
                                    updateRec(rec.id, {
                                      duration_minutes: parseInt(e.target.value, 10),
                                    })
                                  }
                                  className="border border-gray-300 rounded px-2 py-1 text-sm"
                                >
                                  {[15, 30, 45, 60, 90, 120].map((m) => (
                                    <option key={m} value={m}>
                                      {m} min
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={rec.recurrence}
                                  onChange={(e) =>
                                    updateRec(rec.id, {
                                      recurrence: e.target.value as Recommendation['recurrence'],
                                    })
                                  }
                                  className="border border-gray-300 rounded px-2 py-1 text-sm"
                                >
                                  <option value="none">One-time</option>
                                  <option value="daily">
                                    Daily ({MAX_CALENDAR_OCCURRENCES} times)
                                  </option>
                                  <option value="weekly">
                                    Weekly ({MAX_CALENDAR_OCCURRENCES} times)
                                  </option>
                                </select>
                              </div>
                              <button
                                onClick={() => setEditingId(null)}
                                className="text-sm text-blue-600 hover:text-blue-800"
                              >
                                Done
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-medium text-gray-900">{rec.title}</span>
                                <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-gray-200 text-gray-600">
                                  {rec.source_type}
                                </span>
                                {rec.recurrence !== 'none' && (
                                  <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">
                                    <Repeat className="h-3 w-3" />
                                    {rec.recurrence}
                                  </span>
                                )}
                              </div>
                              {rec.description && (
                                <p className="text-sm text-gray-600 mt-0.5">{rec.description}</p>
                              )}
                              <p className="text-xs text-gray-500 mt-1">
                                {DAYS.find((d) => d.key === rec.weekday)?.label} · {rec.start_time}{' '}
                                · {rec.duration_minutes} min
                              </p>
                              <label className="flex items-center gap-2 mt-2 text-xs text-gray-600">
                                <span>Time window:</span>
                                <select
                                  value={rec.window_id ?? recWindow?.id ?? ''}
                                  disabled={rec.added}
                                  onChange={(e) => assignRecWindow(rec.id, e.target.value)}
                                  className="border border-gray-300 rounded px-2 py-1 text-sm text-gray-900"
                                >
                                  {prefs.windows.map((w, i) => (
                                    <option key={w.id} value={w.id}>
                                      {windowLabel(i, w)}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {rec.added ? (
                            <span className="inline-flex items-center gap-1 text-sm text-green-700">
                              <Check className="h-4 w-4" /> Added
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEditingId(editingId === rec.id ? null : rec.id)}
                              className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                              aria-label={`Edit ${rec.title}`}
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}

                <div className="flex items-center justify-between pt-2">
                  <p className="text-sm text-gray-600">{selectedCount} selected</p>
                  <Button
                    type="button"
                    onClick={reviewSelected}
                    disabled={
                      selectedCount === 0 || !status?.connected || generating || savingPrefs
                    }
                    className="bg-green-600 hover:bg-green-700 text-white"
                  >
                    <Calendar className="h-4 w-4 mr-2" />
                    Preview selected blocks
                  </Button>
                </div>
                {!status?.connected && (
                  <p className="text-xs text-amber-700">
                    Connect Google Calendar above to add events.
                  </p>
                )}
                {status?.connected && selectedCount === 0 && pendingCount > 0 && (
                  <p className="text-xs text-gray-500">
                    Select at least one block to preview. Unchecked blocks will not be added.
                  </p>
                )}
              </div>
            )}
          </fieldset>

          {preview && (
            <section
              className="mt-4 space-y-3 rounded-lg border border-blue-200 bg-blue-50 p-4"
              aria-labelledby="calendar-preview-heading"
            >
              <h3
                id="calendar-preview-heading"
                ref={previewHeading}
                tabIndex={-1}
                className="font-semibold text-gray-900"
              >
                Review {preview.length} selected block{preview.length === 1 ? '' : 's'}
              </h3>
              <p className="text-sm text-gray-700">
                Times use your device time zone. Before each block is added, all of its occurrences
                are checked against busy times on your primary Google Calendar
                {status?.connected_email ? ` (${status.connected_email})` : ''}.
              </p>
              <ul className="space-y-2">
                {preview.map(({ id, plan }) => (
                  <li
                    key={id}
                    className="rounded-md border border-blue-100 bg-white p-3 text-sm text-gray-800"
                  >
                    <p className="font-medium">{plan.summary}</p>
                    {plan.description && <p>{plan.description}</p>}
                    <p>
                      {formatBlockTime(plan.startDateTime, plan.timeZone)} –{' '}
                      {formatBlockTime(plan.endDateTime, plan.timeZone)}
                    </p>
                    <p>
                      {plan.timeZone} ·{' '}
                      {plan.recurrence === 'none'
                        ? 'One-time'
                        : `${plan.recurrence === 'daily' ? 'Daily' : 'Weekly'} · ${plan.recurrenceCount} occurrences total`}
                    </p>
                    {plan.recurrence !== 'none' && (
                      <details className="mt-1">
                        <summary className="cursor-pointer">See remaining dates</summary>
                        <ol className="ml-4 list-decimal" start={2}>
                          {plan.occurrences.slice(1).map(({ start, end }) => (
                            <li key={start}>
                              {formatBlockTime(start, plan.timeZone)} –{' '}
                              {formatBlockTime(end, plan.timeZone)}
                            </li>
                          ))}
                        </ol>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
              {previewOverlap && (
                <p className="text-sm text-red-700" role="alert">
                  Selected blocks overlap. Go back to edit them or change your selection.
                </p>
              )}
              {recommendationFeedback}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={adding}
                  onClick={() => setPreview(null)}
                >
                  Back to selection
                </Button>
                <Button
                  type="button"
                  disabled={adding || previewOverlap || !status?.connected}
                  onClick={() => void confirmPreview()}
                >
                  {adding
                    ? 'Checking and adding…'
                    : recsError
                      ? `Retry ${preview.length} unconfirmed`
                      : `Add ${preview.length} to Google Calendar`}
                </Button>
              </div>
            </section>
          )}
        </div>
      </div>
    </AppShell>
  )
}
