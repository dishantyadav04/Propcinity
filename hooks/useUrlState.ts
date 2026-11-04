'use client'

import { useCallback, useMemo } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { mergeUrlState } from '@/lib/url-state'

/**
 * URL-synced state. `defaults` must be a module-level constant so React sees
 * a stable identity and the memo does not thrash.
 */
export function useUrlState<T extends Record<string, string>>(defaults: T) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const state = useMemo(() => {
    const next: Record<string, string> = { ...defaults }
    for (const key of Object.keys(defaults)) {
      const value = searchParams.get(key)
      if (value !== null) next[key] = value
    }
    return next as T
  }, [searchParams, defaults])

  const set = useCallback((patch: Partial<T>) => {
    const next = mergeUrlState(
      new URLSearchParams(searchParams.toString()),
      defaults,
      patch as Record<string, string | undefined>,
    )
    const query = next.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }, [searchParams, pathname, router, defaults])

  return [state, set] as const
}
