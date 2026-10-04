import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabaseAdmin'
import { getSiteUrl } from '@/lib/site-metadata'

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token')?.trim()
  if (!token) {
    return NextResponse.json({ error: 'Missing unsubscribe token.' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('email_alert_partners')
    .delete()
    .eq('unsubscribe_token', token)
    .select('email')
    .maybeSingle()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const site = getSiteUrl()
  const html = `<!DOCTYPE html>
<html><body style="font-family:-apple-system,BlinkMacSystemFont,sans-serif;padding:40px;color:#2b2620;background:#f3eee6;">
  <div style="max-width:480px;margin:0 auto;background:#fffaf3;padding:28px;border-radius:16px;">
    <h1 style="margin:0 0 12px;font-size:22px;">You're unsubscribed</h1>
    <p>${
      data?.email
        ? `We will not send ${data.email} any more LifeStacks accountability summaries.`
        : 'This unsubscribe link is no longer active.'
    }</p>
    <p><a href="${site}" style="color:#1f3d2b;">Visit LifeStacks</a></p>
  </div>
</body></html>`

  return new NextResponse(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}
