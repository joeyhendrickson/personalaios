/** Canonical public site URL for metadata and absolute asset links. */
export function getSiteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    'https://lifestacks.ai'
  )
}

export const siteMetadata = {
  name: 'Life Stacks',
  title: 'Life Stacks — Your goals, habits, and focus: stacked.',
  description:
    'Your goals, habits, and focus: stacked. AI-powered productivity, coaching, and personal growth.',
  tagline: 'Your goals, habits, and focus: stacked.',
} as const
