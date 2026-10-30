export async function readResumeBuilderApiError(
  response: Response,
  fallback: string
): Promise<string> {
  const text = await response.text()
  if (!text.trim()) {
    if (response.status === 401) return 'Please sign in again, then retry the upload.'
    if (response.status === 413) return 'File is too large to upload (max 5 MB).'
    return `${fallback} (HTTP ${response.status})`
  }

  try {
    const data = JSON.parse(text) as { error?: string; details?: string }
    if (data.error?.trim()) {
      return data.details?.trim() ? `${data.error} ${data.details}` : data.error
    }
    if (data.details?.trim()) return data.details
  } catch {
    if (response.status >= 500) {
      return `${fallback} The server returned an unexpected response (HTTP ${response.status}).`
    }
  }

  return `${fallback} (HTTP ${response.status})`
}
