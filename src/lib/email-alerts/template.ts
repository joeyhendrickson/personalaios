import { getSiteUrl } from '@/lib/site-metadata'
import type { ComposedEmail, LifeSnapshot } from './types'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function renderEmailAlertHtml(opts: {
  composed: ComposedEmail
  snapshot: LifeSnapshot
  audience: 'owner' | 'partner'
  unsubscribeUrl?: string | null
}): { html: string; text: string } {
  const { composed, snapshot, audience } = opts
  const site = getSiteUrl()
  const cta = `${site}${composed.ctaPath}${composed.ctaPath.includes('?') ? '&' : '?'}from=email-alert&kind=${composed.kind}`
  const settingsUrl = `${site}/modules/email-alerts`
  const items = composed.items
    .map(
      (item) => `
        <tr>
          <td style="padding:12px 0;border-bottom:1px solid #e8e2d6;">
            <a href="${escapeHtml(`${site}${item.href.startsWith('/') ? item.href : '/dashboard'}?from=email-alert&kind=${composed.kind}`)}"
               style="color:#1f2933;text-decoration:none;font-weight:650;display:block;">
              ${escapeHtml(item.title)}
            </a>
            <div style="color:#6b6258;font-size:13px;margin-top:4px;">${escapeHtml(item.note || '')}</div>
          </td>
        </tr>`
    )
    .join('')

  const partnerBanner =
    audience === 'partner'
      ? `<p style="margin:0 0 16px;padding:12px 14px;background:#fff6e8;border-radius:10px;color:#6b4f2a;font-size:13px;">
          You are receiving this because <strong>${escapeHtml(snapshot.displayName)}</strong> asked you to help them stay accountable. It includes their LifeStacks tasks, habits, and progress.
        </p>`
      : ''

  const stats = [
    `${snapshot.pointsToday} pts today`,
    `${snapshot.pointsThisWeek} this week`,
    snapshot.pointsLastWeek ? `${snapshot.pointsLastWeek} last week` : null,
    snapshot.energy != null ? `Energy ${snapshot.energy}/10` : null,
    snapshot.stress != null ? `Stress ${snapshot.stress}/10` : null,
  ]
    .filter(Boolean)
    .map(
      (s) =>
        `<td style="padding:8px 10px;background:#f4efe6;border-radius:8px;font-size:12px;color:#3f3a34;text-align:center;">${escapeHtml(String(s))}</td>`
    )
    .join('')

  const hero = composed.heroImageUrl
    ? `<a href="${escapeHtml(cta)}"><img src="${escapeHtml(composed.heroImageUrl)}" alt="${escapeHtml(composed.headline)}" width="560" style="display:block;width:100%;max-width:560px;border-radius:14px;margin:0 0 20px;" /></a>`
    : ''

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(composed.subject)}</title>
</head>
<body style="margin:0;background:#f3eee6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Georgia,serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(composed.preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3eee6;padding:24px 0;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:#fffaf3;border-radius:18px;overflow:hidden;">
          <tr>
            <td style="background:linear-gradient(135deg,#1f3d2b 0%,#3d5a3c 60%,#c4a574 100%);padding:22px 28px;color:#fffaf3;">
              <div style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;opacity:.85;">LifeStacks · Email Alerts</div>
              <div style="font-size:22px;font-weight:700;margin-top:6px;">${escapeHtml(composed.headline)}</div>
              <div style="font-size:13px;opacity:.9;margin-top:4px;">${escapeHtml(snapshot.weekday)} · ${escapeHtml(snapshot.localDate)}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px 8px;color:#2b2620;font-size:16px;line-height:1.55;">
              ${partnerBanner}
              ${hero}
              <p style="margin:0 0 16px;">${escapeHtml(composed.intro)}</p>
              <table role="presentation" width="100%" cellspacing="8" cellpadding="0" style="margin:0 0 18px;"><tr>${stats}</tr></table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">${items}</table>
              <p style="margin:18px 0 22px;color:#3f3a34;">${escapeHtml(composed.motivation)}</p>
              <a href="${escapeHtml(cta)}" style="display:inline-block;background:#1f3d2b;color:#fffaf3;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:999px;">
                ${escapeHtml(composed.ctaLabel)}
              </a>
              <p style="margin:22px 0 0;font-size:13px;color:#6b6258;">
                Or open <a href="${escapeHtml(`${site}/modules/calendar-ai?from=email-alert`)}" style="color:#1f3d2b;">Calendar</a>,
                <a href="${escapeHtml(`${site}/modules/fitness-tracker?from=email-alert`)}" style="color:#1f3d2b;">Fitness</a>,
                or <a href="${escapeHtml(settingsUrl)}" style="color:#1f3d2b;">Email Alerts settings</a>.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px 24px;color:#8a8176;font-size:12px;line-height:1.5;">
              ${
                audience === 'owner'
                  ? `You turned this on in LifeStacks Email Alerts. <a href="${escapeHtml(settingsUrl)}" style="color:#6b6258;">Change or stop emails</a>.`
                  : `This is an accountability copy for ${escapeHtml(snapshot.displayName)}.
                     ${
                       opts.unsubscribeUrl
                         ? `<a href="${escapeHtml(opts.unsubscribeUrl)}" style="color:#6b6258;">Unsubscribe from this person’s summaries</a>.`
                         : ''
                     }`
              }
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  const text = [
    composed.headline,
    '',
    composed.intro,
    '',
    ...composed.items.map((item) => `• ${item.title}${item.note ? ` — ${item.note}` : ''}`),
    '',
    composed.motivation,
    '',
    `${composed.ctaLabel}: ${cta}`,
    audience === 'partner' && opts.unsubscribeUrl
      ? `Unsubscribe: ${opts.unsubscribeUrl}`
      : `Settings: ${settingsUrl}`,
  ]
    .filter(Boolean)
    .join('\n')

  return { html, text }
}
