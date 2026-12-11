import { describe, expect, it } from 'vitest'
import { ensureStreamTitle, isPasteLikeStreamTitle } from './stream-title'

describe('stream titles', () => {
  it('flags pasted prose as title', () => {
    const raw = 'I have the ability to give talks about AirBnB (along with a guide/book) and charge'
    expect(isPasteLikeStreamTitle(raw, raw)).toBe(true)
  })

  it('derives definable titles from description', () => {
    const desc = `I have the ability to give talks about AirBnB and charge about $100 per workshop, up to 30 people, with a $300 per month program per user`
    expect(ensureStreamTitle(desc.slice(0, 80), desc)).toBe('Airbnb Revenue Workshop')
  })

  it('keeps good short titles', () => {
    expect(ensureStreamTitle('Airbnb Management Workshop', 'Paid workshops for hosts.')).toBe(
      'Airbnb Management Workshop'
    )
  })
})
