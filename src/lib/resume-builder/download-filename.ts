import type { ResumeDocument } from './types'

export function resumeDownloadBaseName(document: ResumeDocument, targetRole?: string): string {
  return (
    (document.contact.name || targetRole || 'resume')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'resume'
  )
}

export function resumeDownloadFileName(
  document: ResumeDocument,
  targetRole: string | undefined,
  extension: 'pdf' | 'docx'
): string {
  return `${resumeDownloadBaseName(document, targetRole)}.${extension}`
}
