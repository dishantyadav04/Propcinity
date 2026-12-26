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
  const [observed, setObserved] = useState(false)
  const isMounted = forceMount || observed

  useEffect(() => {
    if (isMounted) return

    if (typeof IntersectionObserver === 'undefined') {
      const frameId = window.requestAnimationFrame(() => setObserved(true))
      return () => window.cancelAnimationFrame(frameId)
    }

    const node = hostRef.current
    if (!node) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setObserved(true)
          observer.disconnect()
        }
      },
      { rootMargin },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [isMounted, rootMargin])

  if (isMounted) return <>{children}</>

  return (
    <div ref={hostRef} className={minHeightClassName} aria-busy="true">
      {fallback ?? <div className="h-64 w-full shimmer rounded-[var(--radius)]" />}
    </div>
  )
}
