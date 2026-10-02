'use client'

import { useEffect, useState } from 'react'
import { Image as ImageIcon, Loader2, X } from 'lucide-react'

type ExerciseDemoModalProps = {
  exerciseName: string
  onClose: () => void
}

export function ExerciseDemoModal({ exerciseName, onClose }: ExerciseDemoModalProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setImageUrl(null)

    void fetch(`/api/fitness/exercise-demo?name=${encodeURIComponent(exerciseName)}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(json.error || 'Could not load a demonstration image.')
        if (!cancelled) setImageUrl(typeof json.image_url === 'string' ? json.image_url : null)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load a demonstration image.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [exerciseName])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white">
        <div className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-xl font-semibold text-gray-900">{exerciseName}</h3>
            <button
              type="button"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
              aria-label="Close exercise demonstration"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          <div className="space-y-4">
            <div className="overflow-hidden rounded-lg bg-gray-100">
              {loading ? (
                <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                  <Loader2 className="mb-3 h-10 w-10 animate-spin text-green-600" />
                  <p className="text-sm text-gray-600">Generating a form demonstration…</p>
                </div>
              ) : imageUrl ? (
                <img
                  src={imageUrl}
                  alt={`Demonstration of proper form for ${exerciseName}`}
                  className="h-auto w-full object-cover"
                />
              ) : (
                <div className="px-6 py-12 text-center">
                  <ImageIcon className="mx-auto mb-3 h-12 w-12 text-gray-400" />
                  <p className="text-sm text-gray-600">
                    {error || 'A demonstration image is not available right now.'}
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-lg bg-blue-50 p-4">
              <h4 className="mb-2 font-medium text-gray-900">How to Perform:</h4>
              <ul className="space-y-1 text-sm text-gray-700">
                <li>• Start in the proper position</li>
                <li>• Maintain good form throughout the movement</li>
                <li>• Control the weight/movement</li>
                <li>• Breathe properly during the exercise</li>
                <li>• Complete the full range of motion</li>
              </ul>
            </div>

            <div className="rounded-lg bg-red-50 p-4">
              <h4 className="mb-2 font-medium text-gray-900">Common Mistakes to Avoid:</h4>
              <ul className="space-y-1 text-sm text-gray-700">
                <li>• Using momentum instead of muscle control</li>
                <li>• Not completing the full range of motion</li>
                <li>• Holding your breath during the exercise</li>
                <li>• Using too much weight too soon</li>
              </ul>
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-green-600 px-4 py-2 text-white hover:bg-green-700"
            >
              Got it!
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
