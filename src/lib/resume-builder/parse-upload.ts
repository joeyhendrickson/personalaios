import {
  countWords,
  isAcceptedFileName,
  parseUploadedSampleContent,
} from '@/lib/write-in-my-voice/parse-sample'

const RESUME_EXTRA_EXTENSIONS = new Set(['.pdf', '.doc', '.docx', '.rtf'])

export function isResumeUploadFileName(fileName: string): boolean {
  const dot = fileName.lastIndexOf('.')
  if (dot < 0) return false
  const ext = fileName.slice(dot).toLowerCase()
  return isAcceptedFileName(fileName) || RESUME_EXTRA_EXTENSIONS.has(ext)
}

function decodePdfTextRuns(raw: string): string {
  const matches = raw.match(/\((?:\\.|[^\\)])*\)/g) ?? []
  const parts = matches
    .map((chunk) =>
      chunk
        .slice(1, -1)
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\t/g, '\t')
        .replace(/\\\(/g, '(')
        .replace(/\\\)/g, ')')
        .replace(/\\\\/g, '\\')
    )
    .filter((part) => /[A-Za-z0-9]/.test(part))
  return parts.join(' ')
}

function extractBinaryResumeText(fileName: string, bytes: Uint8Array): string {
  const lower = fileName.toLowerCase()
  const latin = Buffer.from(bytes).toString('latin1')

  if (lower.endsWith('.pdf')) {
    const fromPdf = decodePdfTextRuns(latin).replace(/\s+/g, ' ').trim()
    if (fromPdf.length >= 80) return fromPdf
  }

  if (lower.endsWith('.docx')) {
    const xmlish = latin
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (xmlish.length >= 80) return xmlish
  }

  if (lower.endsWith('.doc') || lower.endsWith('.rtf')) {
    const ascii = latin
      .replace(/[^\x20-\x7E\n\r\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (ascii.length >= 80) return ascii
  }

  return ''
}

export function parseResumeUpload(fileName: string, rawText: string, bytes?: Uint8Array): string {
  const trimmed = rawText.trim()
  if (trimmed.length >= 80) {
    return parseUploadedSampleContent(trimmed, fileName)
  }

  if (bytes && bytes.length > 0) {
    const extracted = extractBinaryResumeText(fileName, bytes)
    if (extracted.length >= 80) return extracted
  }

  if (trimmed.length > 0) return trimmed
  throw new Error(
    'Could not read enough text from this file. Save as .txt or .md, or paste your resume text instead.'
  )
}

export { countWords }
