/** A vision illustration can finish loading without changing the reviewed plan. */
export function reviewAssessmentKey<T extends object>(assessment: T): string {
  return JSON.stringify(assessment, (key, value) =>
    key === 'vision_image_url' || key === 'vision_image_source' ? undefined : value
  )
}
