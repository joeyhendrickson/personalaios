import 'server-only'

import { extractText, getDocumentProxy } from 'unpdf'
import { messageFromUnknown } from './errors'

export async function extractPdfText(bytes: Uint8Array): Promise<string> {
  try {
    const pdf = await getDocumentProxy(bytes)
    const { text } = await extractText(pdf, { mergePages: true })
    return (text ?? '').replace(/\s+/g, ' ').trim()
  } catch (error) {
    const detail = messageFromUnknown(error, 'Unknown PDF error')
    throw new Error(`PDF read failed: ${detail}`)
  }
}
