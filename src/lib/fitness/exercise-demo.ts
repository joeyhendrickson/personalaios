export function slugifyExerciseName(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
  return slug || 'exercise'
}

export function exerciseDemoStoragePath(name: string): string {
  return `exercise-demos/${slugifyExerciseName(name)}.png`
}

export function buildExerciseDemoPrompt(name: string): string {
  const exercise = name.trim().slice(0, 120)
  return [
    `Photorealistic instructional photo of a fit adult demonstrating proper form for ${exercise}.`,
    'Side or three-quarter view, full body visible, gym or home workout setting.',
    'Anatomically correct technique, neutral athletic clothing, face not the focus.',
    'No text, letters, logos, watermarks, UI, or diagrams.',
    'Educational, modest, and generic — not a portrait and not sexualized.',
  ].join(' ')
}
