import { PDFDocument, StandardFonts } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { extractPdfText } from './extract-pdf'

describe('extractPdfText', () => {
  it('reads text from a generated PDF', async () => {
    const pdf = await PDFDocument.create()
    const page = pdf.addPage()
    const font = await pdf.embedFont(StandardFonts.Helvetica)
    const line =
      'Jane Doe is a senior product manager with twelve years of experience leading cross-functional teams.'
    page.drawText(line, { x: 50, y: 700, size: 12, font })
    const bytes = new Uint8Array(await pdf.save())

    const text = await extractPdfText(bytes)
    expect(text.toLowerCase()).toContain('jane doe')
    expect(text.toLowerCase()).toContain('product manager')
  })
})
