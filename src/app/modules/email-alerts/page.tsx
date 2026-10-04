'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, CheckCircle2, Loader2, Mail, Plus, Send, Trash2, Users } from 'lucide-react'
import {
  EMAIL_ALERT_KIND_META,
  EMAIL_ALERT_KINDS,
  type EmailAlertKind,
} from '@/lib/email-alerts/types'

const MODULE_ID = 'email-alerts'

type SettingsResponse = {
  settings: {
    enabled: boolean
    destination_email: string | null
    morning_enabled: boolean
    morning_hour: number
    evening_enabled: boolean
    evening_hour: number
    night_enabled: boolean
    night_hour: number
    spark_enabled: boolean
    spark_hour: number
    challenge_enabled: boolean
    challenge_hour: number
    partners_consented: boolean
  }
  partners: Array<{ id: string; email: string; label: string | null }>
  profile_email: string | null
}

type SendRow = {
  id: string
  kind: string
  local_date: string
  subject: string | null
  recipients: string[]
  preview: boolean
  created_at: string
}

const KIND_HOURS: Record<
  EmailAlertKind,
  { enabledKey: `${EmailAlertKind}_enabled`; hourKey: `${EmailAlertKind}_hour` }
> = {
  morning: { enabledKey: 'morning_enabled', hourKey: 'morning_hour' },
  evening: { enabledKey: 'evening_enabled', hourKey: 'evening_hour' },
  night: { enabledKey: 'night_enabled', hourKey: 'night_hour' },
  spark: { enabledKey: 'spark_enabled', hourKey: 'spark_hour' },
  challenge: { enabledKey: 'challenge_enabled', hourKey: 'challenge_hour' },
}

export default function EmailAlertsPage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [profileEmail, setProfileEmail] = useState('')
  const [enabled, setEnabled] = useState(false)
  const [destinationEmail, setDestinationEmail] = useState('')
  const [toggles, setToggles] = useState<Record<string, boolean>>({
    morning_enabled: true,
    evening_enabled: true,
    night_enabled: true,
    spark_enabled: true,
    challenge_enabled: true,
  })
  const [hours, setHours] = useState<Record<string, number>>({
    morning_hour: 7,
    evening_hour: 20,
    night_hour: 21,
    spark_hour: 11,
    challenge_hour: 15,
  })
  const [partnerEmails, setPartnerEmails] = useState<string[]>([])
  const [partnerDraft, setPartnerDraft] = useState('')
  const [partnersConsented, setPartnersConsented] = useState(false)
  const [previewKind, setPreviewKind] = useState<EmailAlertKind>('morning')
  const [sends, setSends] = useState<SendRow[]>([])

  const applySettings = (data: SettingsResponse) => {
    const s = data.settings
    setEnabled(s.enabled)
    setDestinationEmail(s.destination_email || data.profile_email || '')
    setProfileEmail(data.profile_email || '')
    setToggles({
      morning_enabled: s.morning_enabled,
      evening_enabled: s.evening_enabled,
      night_enabled: s.night_enabled,
      spark_enabled: s.spark_enabled,
      challenge_enabled: s.challenge_enabled,
    })
    setHours({
      morning_hour: s.morning_hour,
      evening_hour: s.evening_hour,
      night_hour: s.night_hour,
      spark_hour: s.spark_hour,
      challenge_hour: s.challenge_hour,
    })
    setPartnersConsented(s.partners_consented)
    setPartnerEmails(data.partners.map((p) => p.email))
  }

  const load = useCallback(async () => {
    setError('')
    try {
      const [settingsRes, historyRes] = await Promise.all([
        fetch('/api/email-alerts/settings'),
        fetch('/api/email-alerts/history'),
      ])
      const settingsJson = await settingsRes.json()
      if (!settingsRes.ok) throw new Error(settingsJson.error || 'Could not load Email Alerts')
      applySettings(settingsJson)
      if (historyRes.ok) {
        const historyJson = await historyRes.json()
        setSends(historyJson.sends || [])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load Email Alerts')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetch('/api/modules/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ moduleId: MODULE_ID }),
    })
    void load()
  }, [load])

  const save = async () => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/email-alerts/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled,
          destination_email: destinationEmail,
          ...toggles,
          ...hours,
          partner_emails: partnerEmails,
          partners_consented: partnersConsented,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Could not save')
      applySettings({ ...json, profile_email: profileEmail })
      setNotice('Saved. Emails use your timezone from Profile.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  const sendPreview = async () => {
    setSending(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/email-alerts/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: previewKind }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Preview failed')
      setNotice(`Preview sent: ${json.subject}`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed')
    } finally {
      setSending(false)
    }
  }

  const addPartner = () => {
    const email = partnerDraft.trim().toLowerCase()
    if (!email) return
    if (partnerEmails.includes(email)) {
      setPartnerDraft('')
      return
    }
    if (partnerEmails.length >= 10) {
      setError('You can add up to 10 accountability emails.')
      return
    }
    setPartnerEmails([...partnerEmails, email])
    setPartnerDraft('')
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-500">
        <Loader2 className="h-5 w-5 animate-spin mr-2" />
        Loading Email Alerts…
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#f6f1e8] text-stone-900">
      <div className="mx-auto max-w-3xl px-4 py-8">
        <Link
          href="/modules"
          className="inline-flex items-center text-sm text-stone-600 hover:text-stone-900"
        >
          <ArrowLeft className="mr-1 h-4 w-4" />
          Stacks
        </Link>

        <div className="mt-5 flex items-start gap-3">
          <div className="rounded-2xl bg-[#1f3d2b] p-3 text-[#fffaf3]">
            <Mail className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Email Alerts</h1>
            <p className="mt-1 text-stone-600">
              A daily pull back into LifeStacks — morning work, evening wrap, night wind-down, a
              week-spark image, and a mid-day challenge. Written from your real goals, projects,
              tasks, habits, calendar, and fitness.
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            {error}
          </div>
        )}
        {notice && (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {notice}
          </div>
        )}

        <section className="mt-6 rounded-2xl bg-white/80 p-5 shadow-sm ring-1 ring-stone-200">
          <label className="flex items-center justify-between gap-4">
            <div>
              <div className="font-medium">Send Email Alerts</div>
              <div className="text-sm text-stone-500">
                Uses your profile timezone for local send hours.
              </div>
            </div>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-5 w-5 accent-[#1f3d2b]"
            />
          </label>
          <label className="mt-4 block text-sm font-medium">
            Your email
            <input
              type="email"
              value={destinationEmail}
              onChange={(e) => setDestinationEmail(e.target.value)}
              placeholder={profileEmail || 'you@email.com'}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
            />
          </label>
          {profileEmail && (
            <p className="mt-1 text-xs text-stone-500">Profile email: {profileEmail}</p>
          )}
        </section>

        <section className="mt-6 space-y-3">
          <h2 className="text-lg font-semibold">Five kinds of emails</h2>
          {EMAIL_ALERT_KINDS.map((kind) => {
            const meta = EMAIL_ALERT_KIND_META[kind]
            const keys = KIND_HOURS[kind]
            return (
              <div
                key={kind}
                className="rounded-2xl bg-white/80 p-4 shadow-sm ring-1 ring-stone-200"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={Boolean(toggles[keys.enabledKey])}
                      onChange={(e) =>
                        setToggles((current) => ({
                          ...current,
                          [keys.enabledKey]: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 accent-[#1f3d2b]"
                    />
                    {meta.title}
                  </label>
                  <label className="ml-auto text-sm text-stone-600">
                    Local hour
                    <select
                      value={hours[keys.hourKey]}
                      onChange={(e) =>
                        setHours((current) => ({
                          ...current,
                          [keys.hourKey]: Number(e.target.value),
                        }))
                      }
                      className="ml-2 rounded-md border border-stone-300 bg-white px-2 py-1"
                    >
                      {Array.from({ length: 24 }, (_, hour) => (
                        <option key={hour} value={hour}>
                          {hour === 0
                            ? '12:00 AM'
                            : hour < 12
                              ? `${hour}:00 AM`
                              : hour === 12
                                ? '12:00 PM'
                                : `${hour - 12}:00 PM`}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <p className="mt-2 text-sm text-stone-600">{meta.blurb}</p>
                {(kind === 'spark' || kind === 'challenge') && (
                  <p className="mt-1 text-xs text-stone-500">
                    {kind === 'spark'
                      ? 'Sends mid-week (Wednesday, or Thursday if this week is behind).'
                      : 'Sends on weekdays when something prioritized is still open.'}
                  </p>
                )}
              </div>
            )
          })}
        </section>

        <section className="mt-6 rounded-2xl bg-white/80 p-5 shadow-sm ring-1 ring-stone-200">
          <div className="flex items-center gap-2 font-semibold">
            <Users className="h-4 w-4" />
            Accountability partners
          </div>
          <p className="mt-2 text-sm text-stone-600">
            Up to 10 people who asked to receive your <strong>morning and evening summaries</strong>
            . They will see your tasks, habits, points, and calendar highlights. Themed reminders
            stay private to you.
          </p>
          <div className="mt-3 flex gap-2">
            <input
              type="email"
              value={partnerDraft}
              onChange={(e) => setPartnerDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addPartner()
                }
              }}
              placeholder="friend@email.com"
              className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={addPartner}
              className="inline-flex items-center rounded-lg bg-stone-900 px-3 py-2 text-sm text-white"
            >
              <Plus className="mr-1 h-4 w-4" />
              Add
            </button>
          </div>
          <ul className="mt-3 space-y-2">
            {partnerEmails.map((email) => (
              <li
                key={email}
                className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-2 text-sm"
              >
                {email}
                <button
                  type="button"
                  onClick={() =>
                    setPartnerEmails((current) => current.filter((item) => item !== email))
                  }
                  className="text-stone-500 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <label className="mt-4 flex items-start gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={partnersConsented}
              onChange={(e) => setPartnersConsented(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#1f3d2b]"
            />
            Each person listed asked to receive my LifeStacks summary emails. I understand this
            shares my personal progress with them. They can unsubscribe from the email footer.
          </label>
        </section>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="inline-flex items-center rounded-full bg-[#1f3d2b] px-5 py-2.5 text-sm font-medium text-[#fffaf3] disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="mr-2 h-4 w-4" />
            )}
            Save alerts
          </button>
          <select
            value={previewKind}
            onChange={(e) => setPreviewKind(e.target.value as EmailAlertKind)}
            className="rounded-full border border-stone-300 bg-white px-3 py-2 text-sm"
          >
            {EMAIL_ALERT_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                Preview {EMAIL_ALERT_KIND_META[kind].title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={sendPreview}
            disabled={sending}
            className="inline-flex items-center rounded-full border border-stone-300 bg-white px-4 py-2 text-sm disabled:opacity-60"
          >
            {sending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-2 h-4 w-4" />
            )}
            Send preview to me
          </button>
        </div>

        {sends.length > 0 && (
          <section className="mt-8">
            <h2 className="text-lg font-semibold">Recent sends</h2>
            <ul className="mt-3 space-y-2">
              {sends.map((row) => (
                <li
                  key={row.id}
                  className="rounded-xl bg-white/80 px-4 py-3 text-sm ring-1 ring-stone-200"
                >
                  <div className="font-medium">
                    {EMAIL_ALERT_KIND_META[row.kind as EmailAlertKind]?.title || row.kind}
                    {row.preview ? ' · preview' : ''}
                  </div>
                  <div className="text-stone-600">{row.subject}</div>
                  <div className="mt-1 text-xs text-stone-500">
                    {row.local_date} · {(row.recipients || []).join(', ')}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
