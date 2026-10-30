import 'server-only'

import { Document, HeadingLevel, Packer, Paragraph, TextRun, type ISectionOptions } from 'docx'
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
    text,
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

export async function buildResumeDocx(
  document: ResumeDocument,
  targetRole?: string
): Promise<Buffer> {
  const children: ISectionOptions['children'] = []

  const name = document.contact.name.trim() || 'Resume'
  children.push(
    new Paragraph({
      text: name,
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 120 },
    })
  )

  const headline = document.headline.trim() || targetRole?.trim() || ''
  if (headline) {
    children.push(bodyParagraph(headline))
  }

  const contact = contactLine(document)
  if (contact) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: contact, size: 18, color: '555555' })],
        spacing: { after: 200 },
      })
    )
  }

  if (document.summary.trim()) {
    children.push(sectionHeading('Professional summary'))
    children.push(bodyParagraph(document.summary.trim()))
  }

  if (document.key_highlights.length) {
    children.push(sectionHeading('Highlights'))
    for (const item of document.key_highlights) {
      children.push(bulletParagraph(item))
    }
  }

  if (document.skills.length) {
    children.push(sectionHeading('Core skills'))
    children.push(bodyParagraph(document.skills.join(' · ')))
  }

  if (document.experience.length) {
    children.push(sectionHeading('Experience'))
    for (const role of document.experience) {
      children.push(roleHeader(role.title, role.company, role.location))
      const dates = roleDates(role.start_date, role.end_date)
      if (dates) children.push(dates)
      for (const bullet of role.bullets) {
        children.push(bulletParagraph(bullet))
      }
    }
  }

  if (document.education.length) {
    children.push(sectionHeading('Education'))
    for (const edu of document.education) {
      const line = `${edu.degree} — ${edu.school}${edu.year ? ` (${edu.year})` : ''}`
      children.push(
        new Paragraph({
          children: [new TextRun({ text: line, bold: true, size: 22 })],
          spacing: { after: 60 },
        })
      )
      if (edu.details?.trim()) {
        children.push(bodyParagraph(edu.details.trim()))
      }
    }
  }

  if (document.certifications?.length) {
    children.push(sectionHeading('Certifications'))
    for (const cert of document.certifications) {
      children.push(bulletParagraph(cert))
    }
  }

  for (const section of document.extra_sections ?? []) {
    if (!section.title.trim() || !section.bullets.length) continue
    children.push(sectionHeading(section.title))
    for (const bullet of section.bullets) {
      children.push(bulletParagraph(bullet))
    }
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  })

  return Packer.toBuffer(doc)
}
