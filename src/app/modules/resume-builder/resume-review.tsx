import { useId } from 'react'
import type {
  ResumeBuilderGeneration,
  ResumeDocument,
  ResumeSourceExcerpt,
} from '@/lib/resume-builder/types'

function BulletEditor({
  bullets,
  label,
  onChange,
  evidence,
}: {
  bullets: string[]
  label: string
  onChange: (bullets: string[]) => void
  evidence?: (bullet: string) => ResumeSourceExcerpt | undefined
}) {
  const editorId = useId()
  return (
    <div className="mt-2 space-y-3">
      {bullets.map((bullet, index) => {
        const excerpt = evidence?.(bullet)
        const statusId = `${editorId}-bullet-${index}-evidence`
        return (
          <div key={index} className="min-w-0">
            <label className="text-xs font-medium text-slate-600">
              <span className="sr-only">{label}, </span>Bullet {index + 1}
              <textarea
                rows={3}
                value={bullet}
                aria-describedby={evidence ? statusId : undefined}
                onChange={(event) => {
                  const value = event.target.value
                  onChange(bullets.map((item, position) => (position === index ? value : item)))
                }}
                className="mt-1 block w-full resize-y rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600"
              />
            </label>
            <div className="mt-1 flex flex-wrap items-start justify-between gap-1">
              {evidence &&
                (excerpt ? (
                  <details id={statusId} className="min-w-0 flex-1 text-xs">
                    <summary className="cursor-pointer break-words font-medium text-sky-800">
                      Source excerpt: {excerpt.source_title}
                    </summary>
                    <blockquote className="mt-1 whitespace-pre-wrap break-words border-l-2 border-sky-200 pl-2 text-slate-700">
                      {excerpt.excerpt}
                    </blockquote>
                  </details>
                ) : (
                  <p id={statusId} className="text-xs font-semibold text-amber-900">
                    No matching excerpt — verify this claim
                  </p>
                ))}
              <button
                type="button"
                aria-label={`Remove ${label}, bullet ${index + 1}`}
                onClick={() => onChange(bullets.filter((_, position) => position !== index))}
                className="ml-auto text-xs text-slate-600 underline hover:text-red-700"
              >
                Remove
              </button>
            </div>
          </div>
        )
      })}
      <button
        type="button"
        aria-label={`Add bullet to ${label}`}
        onClick={() => onChange([...bullets, ''])}
        className="text-xs font-medium text-sky-800 underline hover:text-sky-950"
      >
        Add bullet
      </button>
    </div>
  )
}

export function ResumeReview({
  generation,
  document,
  availableSourceIds,
  onChange,
  disabled,
}: {
  generation: ResumeBuilderGeneration
  document: ResumeDocument
  availableSourceIds: Set<string>
  onChange: (document: ResumeDocument) => void
  disabled: boolean
}) {
  const excerptsByRole = generation.resume_document.experience.map((role, roleIndex) => {
    const excerpts = new Map<string, ResumeSourceExcerpt>()
    const reviewedRole = document.experience[roleIndex]
    if (reviewedRole?.title !== role.title || reviewedRole?.company !== role.company)
      return excerpts
    role.bullets.forEach((bullet, index) => {
      const evidence = generation.experience_evidence[roleIndex]?.[index]
      if (evidence && availableSourceIds.has(evidence.source_id)) excerpts.set(bullet, evidence)
    })
    return excerpts
  })
  const bullets = document.experience.flatMap((role, index) =>
    role.bullets.map((bullet) => excerptsByRole[index]?.has(bullet) ?? false)
  )
  const unmatched = bullets.filter((hasExcerpt) => !hasExcerpt).length
  const headline = document.headline.trim() || generation.target_role.trim()

  return (
    <>
      <div className="mb-5 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-slate-800">
        <h3 className="font-semibold">Experience evidence</h3>
        <p className="mt-1" role="status">
          {bullets.length
            ? `${bullets.length - unmatched} of ${bullets.length} bullets have a source excerpt. ${unmatched} need a source check.`
            : 'No experience bullets to check.'}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          An excerpt is copied from a selected resume. Check that it supports the whole claim.
          Edited wording may lose its match. Review the other sections for accuracy too. Evidence
          and review labels stay out of exports.
        </p>
      </div>
      <fieldset
        disabled={disabled}
        className="min-w-0 space-y-5 break-words text-sm text-slate-800"
      >
        <legend className="sr-only">Review resume content and edit bullets</legend>
        <div>
          <h3 className="text-xl font-bold text-slate-900">
            {document.contact.name.trim() || 'Resume'}
          </h3>
          {headline && <p className="mt-1 font-medium text-slate-700">{headline}</p>}
          <p className="mt-1 text-xs text-slate-500">
            {[
              document.contact.email,
              document.contact.phone,
              document.contact.location,
              document.contact.linkedin,
              document.contact.website,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        {document.summary.trim() && (
          <section>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Professional summary
            </h4>
            <p className="mt-2 whitespace-pre-wrap leading-relaxed">{document.summary.trim()}</p>
          </section>
        )}
        {(document.key_highlights.length > 0 ||
          generation.resume_document.key_highlights.length > 0) && (
          <section>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Highlights
            </h4>
            <BulletEditor
              bullets={document.key_highlights}
              label="Highlights"
              onChange={(key_highlights) => onChange({ ...document, key_highlights })}
            />
          </section>
        )}
        {document.skills.length > 0 && (
          <section>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Core skills
            </h4>
            <p className="mt-2">{document.skills.join(' · ')}</p>
          </section>
        )}
        {document.experience.map((role, roleIndex) => (
          <section key={roleIndex}>
            <h4 className="font-semibold text-slate-900">
              {role.title} — {role.company}
              {role.location ? `, ${role.location}` : ''}
            </h4>
            <p className="text-xs text-slate-500">
              {[role.start_date, role.end_date].filter(Boolean).join(' – ')}
            </p>
            <BulletEditor
              bullets={role.bullets}
              label={`${role.title} at ${role.company} (role ${roleIndex + 1})`}
              onChange={(next) =>
                onChange({
                  ...document,
                  experience: document.experience.map((item, index) =>
                    index === roleIndex ? { ...item, bullets: next } : item
                  ),
                })
              }
              evidence={(bullet) => excerptsByRole[roleIndex]?.get(bullet)}
            />
          </section>
        ))}
        {document.education.map((item, index) => (
          <section key={index}>
            <h4 className="font-semibold text-slate-900">
              {item.degree} — {item.school}
              {item.year ? ` (${item.year})` : ''}
            </h4>
            {item.details?.trim() && <p className="mt-1">{item.details.trim()}</p>}
          </section>
        ))}
        {!!(
          document.certifications?.length || generation.resume_document.certifications?.length
        ) && (
          <section>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Certifications
            </h4>
            <BulletEditor
              bullets={document.certifications ?? []}
              label="Certifications"
              onChange={(certifications) => onChange({ ...document, certifications })}
            />
          </section>
        )}
        {document.extra_sections?.map(
          (section, sectionIndex) =>
            section.title.trim() && (
              <section key={sectionIndex}>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {section.title}
                </h4>
                <BulletEditor
                  bullets={section.bullets}
                  label={`${section.title} (section ${sectionIndex + 1})`}
                  onChange={(next) =>
                    onChange({
                      ...document,
                      extra_sections: document.extra_sections?.map((item, index) =>
                        index === sectionIndex ? { ...item, bullets: next } : item
                      ),
                    })
                  }
                />
              </section>
            )
        )}
      </fieldset>
    </>
  )
}
