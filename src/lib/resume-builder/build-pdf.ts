import 'server-only'

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import type { ResumeDocument } from './types'

const PAGE_WIDTH = 612
const PAGE_HEIGHT = 792
const MARGIN = 54
const LINE_HEIGHT = 13

function wrapText(
  text: string,
  maxWidth: number,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  size: number
): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const test = current ? `${current} ${word}` : word
    if (font.widthOfTextAtSize(test, size) <= maxWidth) {
      current = test
    } else {
      if (current) lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  return lines.length ? lines : ['']
}

function contactLine(doc: ResumeDocument): string {
  const parts = [
    doc.contact.email,
    doc.contact.phone,
    doc.contact.location,
    doc.contact.linkedin,
    doc.contact.website,
  ].filter(Boolean)
  return parts.join(' · ')
}

export async function buildResumePdf(
  document: ResumeDocument,
  targetRole?: string
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica)
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const contentWidth = PAGE_WIDTH - MARGIN * 2

  let page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT])
  let y = PAGE_HEIGHT - MARGIN

  const ensureSpace = (needed: number) => {
    if (y - needed >= MARGIN) return
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT])
    y = PAGE_HEIGHT - MARGIN
  }

  const drawLines = (lines: string[], size: number, bold = false) => {
    const font = bold ? fontBold : fontRegular
    for (const line of lines) {
      const wrapped = wrapText(line, contentWidth, font, size)
      for (const wl of wrapped) {
        ensureSpace(LINE_HEIGHT + 2)
        page.drawText(wl, {
          x: MARGIN,
          y,
          size,
          font,
          color: rgb(0.12, 0.12, 0.15),
        })
        y -= LINE_HEIGHT
      }
    }
  }

  const drawSectionTitle = (title: string) => {
    ensureSpace(28)
    y -= 8
    page.drawLine({
      start: { x: MARGIN, y: y + 6 },
      end: { x: PAGE_WIDTH - MARGIN, y: y + 6 },
      thickness: 0.75,
      color: rgb(0.75, 0.75, 0.78),
    })
    y -= 10
    page.drawText(title.toUpperCase(), {
      x: MARGIN,
      y,
      size: 10,
      font: fontBold,
      color: rgb(0.2, 0.28, 0.45),
    })
    y -= 16
  }

  const name = document.contact.name.trim() || 'Resume'
  page.drawText(name, {
    x: MARGIN,
    y,
    size: 22,
    font: fontBold,
    color: rgb(0.08, 0.1, 0.18),
  })
  y -= 26

  const headline = document.headline.trim() || targetRole?.trim() || ''
  if (headline) {
    drawLines([headline], 11)
    y -= 4
  }

  const contact = contactLine(document)
  if (contact) {
    drawLines([contact], 9)
    y -= 10
  }

  if (document.summary.trim()) {
    drawSectionTitle('Professional summary')
    drawLines([document.summary.trim()], 10)
    y -= 6
  }

  if (document.key_highlights.length) {
    drawSectionTitle('Highlights')
    for (const item of document.key_highlights) {
      drawLines([`• ${item}`], 10)
    }
    y -= 4
  }

  if (document.skills.length) {
    drawSectionTitle('Core skills')
    drawLines([document.skills.join(' · ')], 10)
    y -= 4
  }

  if (document.experience.length) {
    drawSectionTitle('Experience')
    for (const role of document.experience) {
      const dates = [role.start_date, role.end_date].filter(Boolean).join(' – ')
      const header = `${role.title} — ${role.company}${role.location ? `, ${role.location}` : ''}`
      ensureSpace(40)
      page.drawText(header, {
        x: MARGIN,
        y,
        size: 11,
        font: fontBold,
        color: rgb(0.1, 0.1, 0.14),
      })
      y -= LINE_HEIGHT
      if (dates) {
        page.drawText(dates, {
          x: MARGIN,
          y,
          size: 9,
          font: fontRegular,
          color: rgb(0.4, 0.4, 0.45),
        })
        y -= LINE_HEIGHT
      }
      for (const bullet of role.bullets) {
        drawLines([`• ${bullet}`], 10)
      }
      y -= 6
    }
  }

  if (document.education.length) {
    drawSectionTitle('Education')
    for (const edu of document.education) {
      const line = `${edu.degree} — ${edu.school}${edu.year ? ` (${edu.year})` : ''}`
      drawLines([line], 10, true)
      if (edu.details?.trim()) drawLines([edu.details.trim()], 10)
    }
    y -= 4
  }

  if (document.certifications?.length) {
    drawSectionTitle('Certifications')
    for (const cert of document.certifications) {
      drawLines([`• ${cert}`], 10)
    }
  }

  for (const section of document.extra_sections ?? []) {
    if (!section.title.trim() || !section.bullets.length) continue
    drawSectionTitle(section.title)
    for (const bullet of section.bullets) {
      drawLines([`• ${bullet}`], 10)
    }
    y -= 4
  }

  return pdf.save()
}

export function resumeDownloadFileName(document: ResumeDocument, targetRole?: string): string {
  const base = (document.contact.name || targetRole || 'resume')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `${base || 'resume'}.pdf`
}
