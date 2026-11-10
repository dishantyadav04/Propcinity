'use client'

import { useEffect } from 'react'

const SESSION_PREFIX = 'propcinity:view:'

/**
 * Fire one first-party view beacon per project per browser session.
 * The API filters bots and rate-limits by IP; failures are intentionally silent.
 */
export default function ProjectViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    if (!slug) return

    const key = `${SESSION_PREFIX}${slug}`
    try {
      if (window.sessionStorage.getItem(key)) return
      window.sessionStorage.setItem(key, '1')
    } catch {
      // Storage can be unavailable (private mode, embedded webview) — still count once.
    }

    const controller = new AbortController()

    fetch(`/api/projects/${encodeURIComponent(slug)}/view`, {
      method: 'POST',
      keepalive: true,
      signal: controller.signal,
    }).catch(() => {
      // Analytics must never affect the page.
    })

    return () => controller.abort()
  }, [slug])

  return null
}
