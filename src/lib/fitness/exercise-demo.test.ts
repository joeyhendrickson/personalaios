import { describe, expect, it } from 'vitest'
import { exerciseDemoStoragePath, slugifyExerciseName } from './exercise-demo'

describe('exercise demo slugs', () => {
  it('normalizes names for cache keys', () => {
    expect(slugifyExerciseName('Push-ups')).toBe('push-ups')
    expect(slugifyExerciseName('  Romanian Deadlift  ')).toBe('romanian-deadlift')
    expect(exerciseDemoStoragePath('Sit and Reach')).toBe('exercise-demos/sit-and-reach.png')
  })
})
