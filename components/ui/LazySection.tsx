'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

interface LazySectionProps {
  children: ReactNode
  /** Placeholder rendered until the section nears the viewport. */
  fallback?: ReactNode
  /** Force immediate mount (e.g. when the user clicks a jump link or lands on a URL hash). */
  forceMount?: boolean
  /** IntersectionObserver rootMargin to begin loading before the user reaches the section. */
  rootMargin?: string
  /** Optional minimum height to reduce layout shift before mount. */
  minHeightClassName?: string
}

/**
 * Defers mounting below-the-fold heavy sections (and their network fetches / JS chunks)
 * until they scroll near the viewport or are explicitly jumped to via `forceMount`.
 */
export default function LazySection({
  children,
  fallback,
  forceMount = false,
  rootMargin = '320px 0px',
  minHeightClassName = 'min-h-[240px]',
}: LazySectionProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = useState(forceMount)

  useEffect(() => {
    if (forceMount) {
      setMounted(true)
      return
    }
    if (mounted) return

    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      setMounted(true)
      return
    }

    const node = hostRef.current
    if (!node) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setMounted(true)
          observer.disconnect()
        }
      },
      { rootMargin },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [forceMount, mounted, rootMargin])

  if (mounted) return <>{children}</>

  return (
    <div ref={hostRef} className={minHeightClassName} aria-busy="true">
      {fallback ?? <div className="h-64 w-full shimmer rounded-[var(--radius)]" />}
    </div>
  )
}
