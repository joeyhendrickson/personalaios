import {
  sanitizeAttributes,
  type AboutMeAttribute,
  type AboutMeAttributeCategory,
} from './attributes'

type HeuristicSpec = {
  name: string
  category: AboutMeAttributeCategory
  assumption: string
  patterns: RegExp[]
}

export const ATTRIBUTE_HEURISTICS: HeuristicSpec[] = [
  {
    name: 'steadfast',
    category: 'drive',
    assumption: 'You stay with a chosen path longer than most people would.',
    patterns: [
      /\blong[- ]game\b/i,
      /\bstay(?:ed|s|ing)? (?:the )?(?:course|path|plan)\b/i,
      /\bpersist(?:ed|s|ing|ence)?\b/i,
      /\bsee(?:ing)? it through\b/i,
      /\bcommitted to\b/i,
    ],
  },
  {
    name: 'ambitious',
    category: 'drive',
    assumption: 'You measure yourself against a larger future, not just the week in front of you.',
    patterns: [
      /\bambiti(?:on|ous)\b/i,
      /\bcareer (?:goal|path|ladder)\b/i,
      /\bbuilt (?:a |my )?(?:company|startup|business)\b/i,
      /\bpromot(?:ed|ion)\b/i,
      /\bscale(?:d|ing)? (?:the )?(?:company|team|product)\b/i,
    ],
  },
  {
    name: 'self-directed',
    category: 'drive',
    assumption: 'You prefer to set your own direction rather than wait to be assigned one.',
    patterns: [
      /\bself[- ](?:taught|directed|starter)\b/i,
      /\bon my own\b/i,
      /\bfigured it out myself\b/i,
      /\bstarted my own\b/i,
      /\bindependent(?:ly)?\b/i,
    ],
  },
  {
    name: 'private',
    category: 'relating',
    assumption: 'You keep a small inner circle and do not offer your interior life cheaply.',
    patterns: [
      /\bkeep(?:s|ing)? (?:a lot |things )?private\b/i,
      /\bsmall circle\b/i,
      /\bhard to (?:get close|open up)\b/i,
      /\bdon['’]t (?:share|talk about) (?:much|that)\b/i,
      /\bintrovert(?:ed)?\b/i,
    ],
  },
  {
    name: 'loyal',
    category: 'relating',
    assumption: 'Once someone is yours, you stay — and you expect the same in return.',
    patterns: [
      /\bloyal(?:ty)?\b/i,
      /\bstood by\b/i,
      /\bbest friend(?:s)? for (?:years|life)\b/i,
      /\bwould do anything for\b/i,
      /\bfamily (?:first|comes first)\b/i,
    ],
  },
  {
    name: 'nurturing',
    category: 'relating',
    assumption: 'You take care of people, often before you take care of the task.',
    patterns: [
      /\bcare(?:d|s|ing)? for\b/i,
      /\bnurtur(?:e|ed|ing)\b/i,
      /\bhelped (?:them|him|her|my)\b/i,
      /\blook(?:ed)? after\b/i,
      /\bmother(?:ed|ing)?\b/i,
    ],
  },
  {
    name: 'analytical',
    category: 'thinking',
    assumption: 'You break problems into parts before you trust a feeling about them.',
    patterns: [
      /\banalyt(?:ical|ics|yze|ysed|yzed)\b/i,
      /\bdata[- ]driven\b/i,
      /\bspreadsheet\b/i,
      /\broot cause\b/i,
      /\bsystems? think/i,
    ],
  },
  {
    name: 'reflective',
    category: 'thinking',
    assumption: 'You replay meaning, not just events, and you write to understand yourself.',
    patterns: [
      /\breflect(?:ed|ing|ion)?\b/i,
      /\bjournal(?:ed|ing)?\b/i,
      /\bmade me (?:think|realize)\b/i,
      /\blooking back\b/i,
      /\binner (?:life|world|work)\b/i,
    ],
  },
  {
    name: 'curious',
    category: 'thinking',
    assumption: 'You follow questions across domains instead of staying in one lane.',
    patterns: [
      /\bcurious(?:ity)?\b/i,
      /\bwanted to (?:understand|learn|know)\b/i,
      /\bfascinated by\b/i,
      /\bread(?:ing)? (?:everything|widely|a lot)\b/i,
      /\basked (?:why|how)\b/i,
    ],
  },
  {
    name: 'principled',
    category: 'values',
    assumption: 'You would rather be consistent with a value than convenient in the moment.',
    patterns: [
      /\bprinciple[sd]?\b/i,
      /\bintegrity\b/i,
      /\bthe right thing\b/i,
      /\bwould(?: n['’]t| not) compromise\b/i,
      /\bmy values?\b/i,
    ],
  },
  {
    name: 'faith-rooted',
    category: 'values',
    assumption: 'Spiritual or religious language is part of how you explain your life.',
    patterns: [
      /\b(?:god|jesus|prayer|pray(?:ed|ing)|church|gospel|scripture|faith)\b/i,
      /\bspiritual(?:ity|ly)?\b/i,
      /\bcalled to\b/i,
    ],
  },
  {
    name: 'meaning-seeking',
    category: 'values',
    assumption: 'You care more about why a life is lived than how impressive it looks.',
    patterns: [
      /\bmeaning(?:ful)?\b/i,
      /\bpurpose\b/i,
      /\bwhy i(?:['’]m| am) here\b/i,
      /\bwhat matters\b/i,
      /\blegacy\b/i,
    ],
  },
  {
    name: 'high-energy',
    category: 'energy',
    assumption: 'You run hot — more projects, more motion, more intensity than rest.',
    patterns: [
      /\bhigh energy\b/i,
      /\bcan['’]?t sit still\b/i,
      /\brestless\b/i,
      /\bwired\b/i,
      /\balways (?:moving|going|building)\b/i,
    ],
  },
  {
    name: 'recovery-aware',
    category: 'energy',
    assumption: 'You have had to learn limits: sleep, burnout, sobriety, or pacing.',
    patterns: [
      /\bburn(?:ed|t)? ?out\b/i,
      /\bsobriety\b/i,
      /\brecover(?:y|ed|ing)\b/i,
      /\bneed(?:ed|s)? rest\b/i,
      /\banxiety\b/i,
      /\btherapy\b/i,
    ],
  },
  {
    name: 'direct',
    category: 'communication',
    assumption: 'You say the thing plainly and expect others to do the same.',
    patterns: [
      /\bdirect(?:ly)?\b/i,
      /\bblunt\b/i,
      /\bno sugarcoat/i,
      /\bsay(?:s|ing)? (?:it )?like it is\b/i,
      /\bhonest(?:ly|y)?\b/i,
    ],
  },
  {
    name: 'story-driven',
    category: 'communication',
    assumption: 'You make sense of life by narrating it — essays, posts, letters, scenes.',
    patterns: [
      /\bi wrote\b/i,
      /\bmy (?:blog|essay|journal|newsletter)\b/i,
      /\bstory of (?:my|our)\b/i,
      /\bnarrative\b/i,
      /\bchapter (?:of|in) my life\b/i,
    ],
  },
  {
    name: 'builder',
    category: 'identity',
    assumption: 'You recognize yourself by what you make, ship, or put into the world.',
    patterns: [
      /\bi (?:built|launched|shipped|founded|created)\b/i,
      /\bmaking things\b/i,
      /\bside project\b/i,
      /\bproduct\b/i,
      /\bengineer(?:ing)?\b/i,
    ],
  },
  {
    name: 'teacher',
    category: 'identity',
    assumption: 'You metabolize experience by explaining it to someone else.',
    patterns: [
      /\bteach(?:er|ing|es|taught)\b/i,
      /\bmentor(?:ed|ing)?\b/i,
      /\bcoach(?:ed|ing)?\b/i,
      /\bexplain(?:ed|ing)\b/i,
      /\bhelp(?:ed|ing) others (?:learn|understand)\b/i,
    ],
  },
  {
    name: 'seeker',
    category: 'identity',
    assumption: 'You keep moving toward a truer life, even when the old one still works.',
    patterns: [
      /\bsearching for\b/i,
      /\bfiguring out who i\b/i,
      /\bnot who i used to be\b/i,
      /\bbecoming\b/i,
      /\breinvent(?:ed|ing)\b/i,
    ],
  },
  {
    name: 'home-oriented',
    category: 'identity',
    assumption: 'Place, family, and a stable base matter more to you than constant novelty.',
    patterns: [
      /\bhome(?:town)?\b/i,
      /\bmy kids?\b/i,
      /\bmy (?:wife|husband|partner|family)\b/i,
      /\bput down roots\b/i,
      /\bsettled in\b/i,
    ],
  },
]

function snippetAround(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 36)
  const end = Math.min(text.length, index + length + 36)
  return text.slice(start, end).replace(/\s+/g, ' ').trim()
}

export function extractHeuristicAttributes(
  documents: Array<{ title?: string | null; file_name?: string | null; content_text: string }>
): AboutMeAttribute[] {
  const scored = ATTRIBUTE_HEURISTICS.map((spec) => {
    let hits = 0
    const files = new Set<string>()
    const evidence: string[] = []

    for (const doc of documents) {
      const label = doc.title?.trim() || doc.file_name || 'document'
      const text = doc.content_text || ''
      for (const pattern of spec.patterns) {
        pattern.lastIndex = 0
        const match = pattern.exec(text)
        if (!match) continue
        hits += 1
        files.add(label)
        if (evidence.length < 2) {
          evidence.push(`${label}: “${snippetAround(text, match.index ?? 0, match[0].length)}”`)
        }
      }
    }

    if (hits === 0) return null
    const confidence = Math.min(0.88, 0.34 + hits * 0.12 + files.size * 0.08)
    const row: AboutMeAttribute = {
      name: spec.name,
      category: spec.category,
      evidence: evidence.join(' · ') || spec.assumption,
      confidence: Math.round(confidence * 100) / 100,
      assumption: spec.assumption,
    }
    return row
  })
    .filter((row) => row !== null)
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 8)

  return sanitizeAttributes(scored)
}

export function mergePersonalityAttributes(
  heuristic: AboutMeAttribute[],
  generated: AboutMeAttribute[]
): AboutMeAttribute[] {
  const byName = new Map<string, AboutMeAttribute>()
  for (const attr of heuristic) byName.set(attr.name, attr)
  for (const attr of generated) {
    const existing = byName.get(attr.name)
    if (!existing || attr.confidence >= existing.confidence) {
      byName.set(attr.name, {
        ...existing,
        ...attr,
        assumption: attr.assumption || existing?.assumption,
        evidence: attr.evidence || existing?.evidence || '',
      })
    }
  }
  return [...byName.values()].sort((a, b) => b.confidence - a.confidence).slice(0, 10)
}

export function formatAttributeAssumptions(attributes: AboutMeAttribute[]): string {
  if (!attributes.length) return ''
  return attributes
    .map((attr) => {
      const assumption =
        attr.assumption || `This ${attr.category} pattern shows up as “${attr.name}.”`
      return `• ${attr.name} (${attr.category}): ${assumption}`
    })
    .join('\n')
}
