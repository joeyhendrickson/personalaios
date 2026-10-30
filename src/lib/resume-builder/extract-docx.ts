import { unzipSync } from 'fflate'

export function extractDocxText(bytes: Uint8Array): string {
  try {
    const unzipped = unzipSync(bytes)
    const docXml = unzipped['word/document.xml']
    if (!docXml) return ''

    const xml = new TextDecoder().decode(docXml)
    const parts: string[] = []
    const re = /<w:t(?:\s+xml:space="preserve")?>([\s\S]*?)<\/w:t>/g
    for (const match of xml.matchAll(re)) {
      parts.push(match[1])
    }

    return parts
      .join(' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\s+/g, ' ')
      .trim()
  } catch {
    return ''
  }
}
