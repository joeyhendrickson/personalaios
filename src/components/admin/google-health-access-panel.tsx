'use client'

import { useCallback, useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Copy, Check, RefreshCw, HeartPulse } from 'lucide-react'

type AccessRequest = {
  id: string
  google_email: string
  account_email: string | null
  note: string | null
  status: 'pending' | 'approved' | 'dismissed'
  created_at: string
}

export function GoogleHealthAccessPanel() {
  const [requests, setRequests] = useState<AccessRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tableMissing, setTableMissing] = useState(false)
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null)

  const fetchRequests = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/admin/google-health-access')
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(json?.error || 'Failed to load access requests')
        return
      }
      setRequests(Array.isArray(json.requests) ? json.requests : [])
      setTableMissing(!!json.tableMissing)
    } catch {
      setError('Failed to load access requests')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchRequests()
  }, [fetchRequests])

  const updateStatus = async (id: string, status: AccessRequest['status']) => {
    const res = await fetch('/api/admin/google-health-access', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    })
    if (res.ok) {
      await fetchRequests()
    }
  }

  const copyEmail = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email)
      setCopiedEmail(email)
      setTimeout(() => setCopiedEmail(null), 2000)
    } catch {
      /* ignore */
    }
  }

  const pending = requests.filter((r) => r.status === 'pending')

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <HeartPulse className="h-5 w-5" />
          Google Health OAuth Access
        </CardTitle>
        <CardDescription>
          Users see Error 403 until their Google email is added as a Test user in Google Cloud
          Console, or until the OAuth app is published and verified for Health scopes.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert>
          <AlertDescription className="text-sm space-y-2">
            <p>
              <strong>Quick fix:</strong> Google Cloud Console → APIs &amp; Services → OAuth consent
              screen → <strong>Test users</strong> → Add the Google email below → Save.
            </p>
            <p>
              <strong>Production:</strong> Publish the app and complete{' '}
              <a
                href="https://developers.google.com/health/app-verification"
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                Google Health app verification
              </a>{' '}
              (required for unrestricted public access).
            </p>
          </AlertDescription>
        </Alert>

        {tableMissing && (
          <Alert>
            <AlertDescription>
              Run migration <code>096_google_health_access_requests.sql</code> to persist requests
              in the admin dashboard.
            </AlertDescription>
          </Alert>
        )}

        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            {pending.length} pending request{pending.length === 1 ? '' : 's'}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchRequests()}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>

        {error && (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        )}

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : pending.length === 0 ? (
          <p className="text-sm text-muted-foreground">No pending Google Health access requests.</p>
        ) : (
          <div className="space-y-3">
            {pending.map((req) => (
              <div key={req.id} className="rounded-lg border p-4 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{req.google_email}</span>
                  <Badge variant="secondary">pending</Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void copyEmail(req.google_email)}
                  >
                    {copiedEmail === req.google_email ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
                {req.account_email && (
                  <p className="text-xs text-muted-foreground">
                    LifeStacks account: {req.account_email}
                  </p>
                )}
                {req.note && <p className="text-sm text-muted-foreground">{req.note}</p>}
                <p className="text-xs text-muted-foreground">
                  Requested {new Date(req.created_at).toLocaleString()}
                </p>
                <div className="flex gap-2 pt-1">
                  <Button size="sm" onClick={() => void updateStatus(req.id, 'approved')}>
                    Mark approved
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void updateStatus(req.id, 'dismissed')}
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
