'use client'

import { useEffect, useState } from 'react'
import type { UnderstandingSnapshot } from '@/lib/about-me/understanding'

export function useUnderstanding(): UnderstandingSnapshot | null {
  const [understanding, setUnderstanding] = useState<UnderstandingSnapshot | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetch('/api/about-me/profile', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.understanding) setUnderstanding(json.understanding)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  return understanding
}
