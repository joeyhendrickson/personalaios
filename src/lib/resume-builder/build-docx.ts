import 'server-only'

import { Document, HeadingLevel, Packer, Paragraph, Tab, TextRun } from 'docx'
import type { ResumeDocument } from './types'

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

function sectionHeading(title: string): Paragraph {
  return new Paragraph({
    text: title.toUpperCase(),
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 120 },
  })
}

function bodyParagraph(text: string): Paragraph {
  return new Paragraph({
    children: [new TextRun({ text, size: 22 })],
    spacing: { after: 120 },
  })
}

function bulletParagraph(text: string): Paragraph {
  return new Paragraph({
    children: text.split(/\r\n|\r|\n/u).map(
      (line, index) =>
        new TextRun({
          children: line
            .split('\t')
            .flatMap((part, column) => (column === 0 ? [part] : [new Tab(), part])),
          break: index > 0 ? 1 : undefined,
        })
    ),
    bullet: { level: 0 },
    spacing: { after: 60 },
  })
}

function roleHeader(title: string, company: string, location?: string): Paragraph {
  const place = location ? `, ${location}` : ''
  return new Paragraph({
    children: [
      new TextRun({
        text: `${title} — ${company}${place}`,
        bold: true,
        size: 22,
      }),
    ],
    spacing: { before: 120, after: 40 },
  })
}

function roleDates(start?: string, end?: string): Paragraph | null {
  const dates = [start, end].filter(Boolean).join(' – ')
  if (!dates) return null
  return new Paragraph({
    children: [new TextRun({ text: dates, size: 18, color: '666666' })],
    spacing: { after: 80 },
  })
}

function buildResumeSectionParagraphs(document: ResumeDocument, targetRole?: string): Paragraph[] {
  const paragraphs: Paragraph[] = []

  const name = document.contact.name.trim() || 'Resume'
  paragraphs.push(
    new Paragraph({
      text: name,
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 120 },
    })
  )

  const headline = document.headline.trim() || targetRole?.trim() || ''
  if (headline) {
    paragraphs.push(bodyParagraph(headline))
  }

  const contact = contactLine(document)
  if (contact) {
    paragraphs.push(
      new Paragraph({
        children: [new TextRun({ text: contact, size: 18, color: '555555' })],
        spacing: { after: 200 },
      })
    )
  }

  if (document.summary.trim()) {
    paragraphs.push(sectionHeading('Professional summary'))
    paragraphs.push(bodyParagraph(document.summary.trim()))
  }

  if (document.key_highlights.length) {
    paragraphs.push(sectionHeading('Highlights'))
    for (const item of document.key_highlights) {
      paragraphs.push(bulletParagraph(item))
    }
  }

  if (document.skills.length) {
    paragraphs.push(sectionHeading('Core skills'))
    paragraphs.push(bodyParagraph(document.skills.join(' · ')))
  }

  if (document.experience.length) {
    paragraphs.push(sectionHeading('Experience'))
    for (const role of document.experience) {
      paragraphs.push(roleHeader(role.title, role.company, role.location))
      const dates = roleDates(role.start_date, role.end_date)
      if (dates) paragraphs.push(dates)
      for (const bullet of role.bullets) {
        paragraphs.push(bulletParagraph(bullet))
      }
    }
  }

  if (document.education.length) {
    paragraphs.push(sectionHeading('Education'))
    for (const edu of document.education) {
      const line = `${edu.degree} — ${edu.school}${edu.year ? ` (${edu.year})` : ''}`
      paragraphs.push(
        new Paragraph({
          children: [new TextRun({ text: line, bold: true, size: 22 })],
          spacing: { after: 60 },
        })
      )
      if (edu.details?.trim()) {
        paragraphs.push(bodyParagraph(edu.details.trim()))
      }
    }
  }

  if (document.certifications?.length) {
    paragraphs.push(sectionHeading('Certifications'))
    for (const cert of document.certifications) {
      paragraphs.push(bulletParagraph(cert))
    }
  }

  for (const section of document.extra_sections ?? []) {
    if (!section.title.trim() || !section.bullets.length) continue
    paragraphs.push(sectionHeading(section.title))
    for (const bullet of section.bullets) {
      paragraphs.push(bulletParagraph(bullet))
    }
  }

  return paragraphs
}

export async function buildResumeDocx(
  document: ResumeDocument,
  targetRole?: string
): Promise<Buffer> {
  const doc = new Document({
    sections: [{ properties: {}, children: buildResumeSectionParagraphs(document, targetRole) }],
  })

  return Packer.toBuffer(doc)
}
