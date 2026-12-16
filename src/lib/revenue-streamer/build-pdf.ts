import 'server-only'

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import type { RsDetailedPlan, RsRoadmap, RsSession, RsStream } from './types'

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

export async function buildRevenuePlanPdf(input: {
  session: RsSession
  streams: RsStream[]
  plan: RsDetailedPlan
  roadmap: RsRoadmap | null
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica)
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const encodable = new Set(fontRegular.getCharacterSet())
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
      // Built-in Helvetica is WinAnsi. Keep supported text and avoid failing the whole export
      // when a stream title or model result includes an emoji or another unsupported glyph.
      const safe = Array.from(line, (char) => {
        if (/\s/.test(char)) return ' '
        if (encodable.has(char.codePointAt(0)!)) return char
        const base = char.normalize('NFKD').replace(/\p{M}/gu, '')
        return base && Array.from(base).every((c) => encodable.has(c.codePointAt(0)!)) ? base : '?'
      }).join('')
      for (const wl of wrapText(safe, contentWidth, font, size)) {
        ensureSpace(LINE_HEIGHT + 2)
        page.drawText(wl, {
          x: MARGIN,
          y,
          size,
          font,
          color: rgb(0.1, 0.1, 0.12),
        })
        y -= LINE_HEIGHT
      }
    }
  }

  drawLines([input.plan.title || 'Revenue Streamer Plan'], 18, true)
  y -= 6
  if (input.session.goal_revenue_usd) {
    drawLines(
      [
        `Goal: $${input.session.goal_revenue_usd.toLocaleString()} in ${input.session.goal_months ?? '?'} months`,
      ],
      11
    )
  }
  y -= 8
  drawLines(['Executive summary'], 13, true)
  drawLines([input.plan.executive_summary], 10)
  y -= 10

  drawLines(['Revenue streams'], 13, true)
  for (const s of input.streams.filter((x) => x.included_in_plan)) {
    drawLines(
      [
        `• ${s.title} (value ${s.value_score}/10, difficulty ${s.difficulty}/10, probability ${s.probability}/10)`,
      ],
      10
    )
    if (s.action_plan?.summary) drawLines([s.action_plan.summary], 9)
    y -= 4
  }
  y -= 6

  if (input.roadmap?.notes) {
    drawLines(['Roadmap'], 13, true)
    drawLines([input.roadmap.notes], 10)
    y -= 8
  }

  drawLines(['Actions'], 13, true)
  for (const action of input.plan.actions) {
    const stream = input.streams.find((s) => s.id === action.stream_id)
    drawLines([`Week ${action.due_week}: ${action.title}`], 10, true)
    drawLines([action.description], 9)
    if (stream) drawLines([`Stream: ${stream.title}`], 8)
    y -= 4
  }

  return pdf.save()
}
