'use client'

import { useCallback, useEffect, useState } from 'react'
import { storage, STORAGE_KEYS } from '@/lib/storage'
import { DASHBOARD_EVENT } from '@/lib/dashboard-list'

/**
 * Reads curated + rejected ids from localStorage and keeps them fresh when:
 *  - this tab changes them (custom 'curatedUpdated' event)
 *  - another tab changes them ('storage' event)
 *  - the user comes back to the tab (focus / visibilitychange)
 *
 * @param eager read localStorage during the first render (no empty first frame).
 *   Only use it on pages whose first client render does not depend on these ids
 *   while hydrating (the Dashboard is a skeleton until the auth check finishes).
 *   Pages that render server HTML from these ids (Explore) keep the default.
 */
function readShortlistedIds(): string[] {
  const curated = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, [])
  const saved = storage.get<string[]>(STORAGE_KEYS.SAVED_IDS, [])
  return Array.from(new Set([...curated, ...saved]))
}

export function useDashboardSelection(eager = false) {
  const canRead = eager && typeof window !== 'undefined'
  const [curatedIds, setCuratedIds] = useState<string[]>(() => (canRead ? storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []) : []))
  const [shortlistedIds, setShortlistedIds] = useState<string[]>(() => (canRead ? readShortlistedIds() : []))
  const [rejectedIds, setRejectedIds] = useState<string[]>(() => (canRead ? storage.get<string[]>(STORAGE_KEYS.REJECTED_IDS, []) : []))
  const [ready, setReady] = useState(canRead)

  const refresh = useCallback(() => {
    setCuratedIds(storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []))
    setShortlistedIds(readShortlistedIds())
    setRejectedIds(storage.get<string[]>(STORAGE_KEYS.REJECTED_IDS, []))
    setReady(true)
  }, [])

  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (active) refresh()
    })

    const onStorage = (e: StorageEvent) => {
      if (
        e.key === null ||
        e.key === STORAGE_KEYS.CURATED_IDS ||
        e.key === STORAGE_KEYS.SAVED_IDS ||
        e.key === STORAGE_KEYS.REJECTED_IDS
      ) {
        refresh()
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }

    window.addEventListener(DASHBOARD_EVENT, refresh)
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      window.removeEventListener(DASHBOARD_EVENT, refresh)
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  return { curatedIds, shortlistedIds, rejectedIds, ready, refresh }
}
