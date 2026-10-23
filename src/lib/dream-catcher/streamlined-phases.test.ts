import { describe, expect, it } from 'vitest'
import {
  isSectionCompletion,
  isSectionRevision,
  isVisionAcceptance,
  nextStreamlinedPhase,
} from './streamlined-phases'

describe('nextStreamlinedPhase', () => {
  it('advances vision to goals', () => {
    expect(nextStreamlinedPhase('vision')).toBe('goals')
  })

  it('advances goals to projects', () => {
    expect(nextStreamlinedPhase('goals')).toBe('projects')
  })
})

describe('isSectionCompletion', () => {
  it('treats keeping the vision as complete', () => {
    expect(
      isSectionCompletion(
        'Yes — keep this vision. These details are complete. Let’s shape the goals from it.'
      )
    ).toBe(true)
    expect(isVisionAcceptance('Yes — keep this vision.')).toBe(true)
    expect(isSectionCompletion('yes')).toBe(true)
    expect(isSectionCompletion('This vision is complete')).toBe(true)
  })

  it('does not treat a rewrite request as complete', () => {
    expect(
      isSectionCompletion(
        'Rewrite the vision so it is bolder and more specific. Stay on the vision — do not move to goals yet.'
      )
    ).toBe(false)
    expect(isSectionRevision('Please tweak the targets.')).toBe(true)
  })

  it('treats later section confirmations as complete', () => {
    expect(isSectionCompletion('These goals are complete. Let’s define the projects next.')).toBe(
      true
    )
    expect(isSectionCompletion('These projects are complete.')).toBe(true)
    expect(isSectionCompletion('These first steps are complete.')).toBe(true)
    expect(isSectionCompletion('The Life Plan looks right. Let’s lock it in.')).toBe(true)
  })
})
