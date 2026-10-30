import {
  countWords,
  isAcceptedFileName,
  parseUploadedSampleContent,
} from '@/lib/write-in-my-voice/parse-sample'
import { extractDocxText } from './extract-docx'
import { sanitizeResumeStorageText } from './sanitize-text'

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

function extractLegacyBinaryText(fileName: string, bytes: Uint8Array): string {
  const lower = fileName.toLowerCase()
  const latin = Buffer.from(bytes).toString('latin1')

  if (lower.endsWith('.pdf')) {
    return decodePdfTextRuns(latin).replace(/\s+/g, ' ').trim()
  }

  if (lower.endsWith('.doc') || lower.endsWith('.rtf')) {
    return latin
      .replace(/[^\x20-\x7E\n\r\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  return ''
}

function decodeUploadBytes(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: false })
    .decode(bytes)
    .replace(/^\uFEFF/, '')
    .trim()
}

export async function parseResumeUploadFromFile(
  fileName: string,
  bytes: Uint8Array,
  extractPdf: (data: Uint8Array) => Promise<string>
): Promise<string> {
  const lower = fileName.toLowerCase()

  if (lower.endsWith('.pdf')) {
    let text = ''
    try {
      text = await extractPdf(bytes)
    } catch (error) {
      console.warn('[resume-builder] PDF extract failed, trying legacy fallback', error)
    }
    if (countWords(text) < 20) {
      text = extractLegacyBinaryText(fileName, bytes)
    }
    if (countWords(text) >= 20) return sanitizeResumeStorageText(text)
    throw new Error(
      'Could not read enough text from this PDF. If it is a scan or image-only file, paste the resume text instead. Text-based PDFs work best.'
    )
  }

  if (lower.endsWith('.docx')) {
    const text = extractDocxText(bytes)
    if (countWords(text) >= 20) return sanitizeResumeStorageText(text)
    throw new Error(
      'Could not read enough text from this Word file. Try saving as .txt or paste your resume text.'
    )
  }

  if (lower.endsWith('.doc') || lower.endsWith('.rtf')) {
    const text = extractLegacyBinaryText(fileName, bytes)
    if (countWords(text) >= 20) return sanitizeResumeStorageText(text)
    throw new Error(
      'Could not read enough text from this document. Save as .docx or .txt, or paste your resume text.'
    )
  }

  const raw = decodeUploadBytes(bytes)
  if (!raw) {
    throw new Error('Uploaded file appears empty.')
  }
  return sanitizeResumeStorageText(parseUploadedSampleContent(fileName, raw))
}

export function parseResumeUploadPasted(content: string): string {
  return sanitizeResumeStorageText(content)
}

export { countWords }
