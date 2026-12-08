import { describe, expect, it } from 'vitest'
import { LIFE_HACK_CATALOG, formatLifeHacksForCoachPrompt } from './catalog'

describe('LIFE_HACK_CATALOG', () => {
  it('lists Sobriety Tracker so it appears in Available Stacks', () => {
    const sobriety = LIFE_HACK_CATALOG.find((module) => module.id === 'sobriety-tracker')
    expect(sobriety).toMatchObject({
      id: 'sobriety-tracker',
      title: 'Sobriety Tracker',
      category: 'Wellness',
    })
  })

  it('lists Resume Builder so it appears in Available Stacks', () => {
    const resume = LIFE_HACK_CATALOG.find((module) => module.id === 'resume-builder')
    expect(resume).toMatchObject({
      id: 'resume-builder',
      title: 'Resume Builder',
      category: 'Productivity',
    })
  })

  it('lists Fears to Action Method so it appears in Available Stacks', () => {
    const fears = LIFE_HACK_CATALOG.find((module) => module.id === 'fears-to-action')
    expect(fears).toMatchObject({
      id: 'fears-to-action',
      title: 'Fears to Action Method',
      category: 'Wellness',
    })
  })

  it('lists Revenue Streamer so it appears in Available Stacks', () => {
    const rs = LIFE_HACK_CATALOG.find((module) => module.id === 'revenue-streamer')
    expect(rs).toMatchObject({
      id: 'revenue-streamer',
      title: 'Revenue Streamer',
      category: 'Finance',
    })
  })

  it('lists Demon Slayer so it appears in Available Stacks', () => {
    const ds = LIFE_HACK_CATALOG.find((module) => module.id === 'demon-slayer')
    expect(ds).toMatchObject({
      id: 'demon-slayer',
      title: 'Demon Slayer',
      category: 'Wellness',
    })
  })

  it('lists About Me so it appears in Available Stacks', () => {
    const aboutMe = LIFE_HACK_CATALOG.find((module) => module.id === 'about-me')
    expect(aboutMe).toMatchObject({
      id: 'about-me',
      title: 'About Me',
      category: 'Wellness',
    })
  })

  it('recommends Sobriety Tracker when it is not installed', () => {
    const prompt = formatLifeHacksForCoachPrompt(new Set())
    expect(prompt).toContain('Sobriety Tracker')

    const installed = formatLifeHacksForCoachPrompt(new Set(['sobriety-tracker']))
    expect(installed).not.toContain('Sobriety Tracker')
  })
})
