import {
  countWords,
  isAcceptedFileName,
  parseUploadedSampleContent,
} from '@/lib/write-in-my-voice/parse-sample'
import { ABOUT_ME_SOURCE_TYPES, type AboutMeSourceType } from './constants'

export { countWords, isAcceptedFileName, parseUploadedSampleContent }

export function inferAboutMeSourceType(
  fileName: string,
  override?: string | null
): AboutMeSourceType {
  if (override && (ABOUT_ME_SOURCE_TYPES as readonly string[]).includes(override)) {
    return override as AboutMeSourceType
  }

  const lower = fileName.toLowerCase()
  if (lower.includes('facebook') || lower.includes('fb_') || lower.includes('instagram')) {
    return 'facebook'
  }
  if (lower.includes('resume') || lower.includes('cv') || lower.includes('curriculum')) {
    return 'resume'
  }
  if (lower.includes('blog')) return 'blog'
  if (
    lower.includes('website') ||
    lower.includes('about.html') ||
    lower.includes('homepage') ||
    lower.endsWith('.html') ||
    lower.endsWith('.htm')
  ) {
    return 'website'
  }
  if (
    lower.includes('journal') ||
    lower.includes('essay') ||
    lower.includes('letter') ||
    lower.includes('writing')
  ) {
    return 'writing'
  }
  if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.docx')) {
    return 'document'
  }
  return 'other'
}
