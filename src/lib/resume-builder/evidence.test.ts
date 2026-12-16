import { describe, expect, it } from 'vitest'
import { resolveExperienceEvidence, verifyEvidenceProposals } from './evidence'
import type { ResumeDocument } from './types'

const source = {
  id: 'selected',
  title: 'Engineering resume',
  file_name: 'engineering.pdf',
  content_text:
    'Acme — Engineer\nReduced production incidents by 20%\nthrough pipeline automation.',
}
const original = 'Reduced production incidents by 20%\nthrough pipeline automation.'
const bullet = 'Automated the pipeline and cut production incidents by 20%.'
const makeDocument = (bullets = [bullet]): ResumeDocument => ({
  contact: { name: 'Jane Doe' },
  headline: '',
  summary: '',
  key_highlights: [],
  skills: [],
  experience: [{ title: 'Engineer', company: 'Acme', bullets }],
  education: [],
})
const proposal = {
  role_index: 0,
  bullet_index: 0,
  source_number: 1,
  quote: original.replace('\n', ' '),
}

describe('experience evidence', () => {
  it('displays the literal source slice rather than the model’s whitespace-normalized suggestion', () => {
    const doc = makeDocument()
    const anchors = verifyEvidenceProposals(doc, [source], [proposal])
    expect(anchors).toHaveLength(1)
    expect(resolveExperienceEvidence(doc, [source], [source.id], anchors)).toEqual([
      [{ source_id: source.id, source_title: source.title, excerpt: original }],
    ])
  })

  it('rejects fabricated quotations, invalid source indices, and unsupported metrics', () => {
    expect(
      verifyEvidenceProposals(
        makeDocument(),
        [source],
        [
          {
            ...proposal,
            quote: 'Reduced production incidents by 40% through pipeline automation.',
          },
          { ...proposal, source_number: 2 },
        ]
      )
    ).toEqual([])
    expect(
      verifyEvidenceProposals(makeDocument([bullet.replace('20%', '200%')]), [source], [proposal])
    ).toEqual([])
    expect(
      verifyEvidenceProposals(makeDocument([bullet.replace('20%', '20%+')]), [source], [proposal])
    ).toEqual([])
  })

  it('rejects an unrelated quote even when it exists in the source', () => {
    const unrelated = 'Prepared recruiting presentations alongside the hiring team.'
    const differentSource = { ...source, content_text: `${source.content_text}\n${unrelated}` }
    expect(
      verifyEvidenceProposals(
        makeDocument(),
        [differentSource],
        [{ ...proposal, quote: unrelated }]
      )
    ).toEqual([])
  })

  it('never carries an old excerpt forward to edited wording or deleted/excluded sources', () => {
    const doc = makeDocument()
    const anchors = verifyEvidenceProposals(doc, [source], [proposal])
    expect(
      resolveExperienceEvidence(
        makeDocument([`${bullet} Globally.`]),
        [source],
        [source.id],
        anchors
      )
    ).toEqual([[null]])
    expect(resolveExperienceEvidence(doc, [], [source.id], anchors)).toEqual([[null]])
    expect(resolveExperienceEvidence(doc, [source], ['another'], anchors)).toEqual([[null]])
  })

  it('recovers exact legacy evidence and leaves unmatched claims flagged', () => {
    const doc = makeDocument([proposal.quote, bullet])
    expect(resolveExperienceEvidence(doc, [source], [source.id], [])).toEqual([
      [{ source_id: source.id, source_title: source.title, excerpt: original }, null],
    ])
  })

  it('does not cite a different employer or material beyond the prompt excerpt', () => {
    const differentEmployer = {
      ...source,
      content_text: source.content_text.replace('Acme', 'OtherCo'),
    }
    expect(verifyEvidenceProposals(makeDocument(), [differentEmployer], [proposal])).toEqual([])
    const outsideExcerpt = {
      ...source,
      content_text: `${'x'.repeat(10_000)}\n${source.content_text}`,
    }
    expect(verifyEvidenceProposals(makeDocument(), [outsideExcerpt], [proposal])).toEqual([])
  })
})
