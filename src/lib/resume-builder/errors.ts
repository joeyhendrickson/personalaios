export function messageFromUnknown(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim()
  }
  if (typeof error === 'string' && error.trim()) {
    return error.trim()
  }
  if (error && typeof error === 'object') {
    const record = error as Record<string, unknown>
    if (typeof record.message === 'string' && record.message.trim()) {
      return record.message.trim()
    }
    if (typeof record.error === 'string' && record.error.trim()) {
      return record.error.trim()
    }
    if (typeof record.details === 'string' && record.details.trim()) {
      return record.details.trim()
    }
  }
  return fallback
}

export function isResumeParseUserError(message: string): boolean {
  return (
    /could not read enough text/i.test(message) ||
    /too short/i.test(message) ||
    /unsupported file/i.test(message) ||
    /upload a file or paste/i.test(message) ||
    /appears empty/i.test(message) ||
    /too large/i.test(message)
  )
}

export function isMissingResumeBuilderTable(error: unknown): boolean {
  const message = messageFromUnknown(error, '')
  return /resume_builder|does not exist|schema cache|could not find the table/i.test(message)
}

export function isUnsupportedUnicodeEscapeError(error: unknown): boolean {
  return /unsupported Unicode escape sequence/i.test(messageFromUnknown(error, ''))
}
