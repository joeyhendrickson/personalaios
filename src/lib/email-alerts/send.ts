import 'server-only'

import { Resend } from 'resend'
import { getResendFromEmail } from '@/lib/integrations/resend-outreach'
import { getSiteUrl } from '@/lib/site-metadata'
import { composeEmailAlert } from './compose'
import { maybeGenerateAlertHero } from './hero-image'
import { renderEmailAlertHtml } from './template'
import type { EmailAlertKind, EmailAlertPartner, LifeSnapshot } from './types'
import { isSummaryEmailKind } from './types'

function getResend() {
  const key = process.env.RESEND_API_KEY?.trim()
  if (!key) return null
  return new Resend(key)
}

function fromAddress(): string {
  return getResendFromEmail() || 'Life Stacks <noreply@lifestacks.ai>'
}

export type SendAlertResult = {
  kind: EmailAlertKind
  subject: string
  recipients: string[]
  heroImageUrl: string | null
  resendIds: string[]
  preview: boolean
}

export async function deliverEmailAlert(opts: {
  kind: EmailAlertKind
  snapshot: LifeSnapshot
  ownerEmail: string
  partners: EmailAlertPartner[]
  includePartners: boolean
  preview?: boolean
}): Promise<SendAlertResult> {
  const resend = getResend()
  if (!resend) {
    throw new Error('Email service is not configured (RESEND_API_KEY).')
  }

  const composed = await composeEmailAlert(opts.kind, opts.snapshot)
  composed.heroImageUrl = await maybeGenerateAlertHero(opts.kind, opts.snapshot)

  const ownerRendered = renderEmailAlertHtml({
    composed,
    snapshot: opts.snapshot,
    audience: 'owner',
  })

  const resendIds: string[] = []
  const recipients = [opts.ownerEmail]

  const ownerSend = await resend.emails.send({
    from: fromAddress(),
    to: [opts.ownerEmail],
    subject: composed.subject,
    html: ownerRendered.html,
    text: ownerRendered.text,
  })
  if (ownerSend.error) throw new Error(ownerSend.error.message)
  if (ownerSend.data?.id) resendIds.push(ownerSend.data.id)

  const shouldCopyPartners =
    opts.includePartners &&
    !opts.preview &&
    isSummaryEmailKind(opts.kind) &&
    opts.partners.length > 0

  if (shouldCopyPartners) {
    for (const partner of opts.partners) {
      const unsub = `${getSiteUrl()}/api/email-alerts/unsubscribe?token=${partner.unsubscribe_token}`
      const copy = renderEmailAlertHtml({
        composed,
        snapshot: opts.snapshot,
        audience: 'partner',
        unsubscribeUrl: unsub,
      })
      const sent = await resend.emails.send({
        from: fromAddress(),
        to: [partner.email],
        subject: `${opts.snapshot.firstName}’s LifeStacks · ${composed.subject}`,
        html: copy.html,
        text: copy.text,
      })
      if (!sent.error) {
        recipients.push(partner.email)
        if (sent.data?.id) resendIds.push(sent.data.id)
      }
    }
  }

  return {
    kind: opts.kind,
    subject: composed.subject,
    recipients,
    heroImageUrl: composed.heroImageUrl || null,
    resendIds,
    preview: Boolean(opts.preview),
  }
}
