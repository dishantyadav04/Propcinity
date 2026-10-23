'use client'

import { useCallback, useEffect, useState } from 'react'
import { storage, STORAGE_KEYS } from '@/lib/storage'
import { DASHBOARD_EVENT } from '@/lib/dashboard-list'

/**
 * Reads curated + rejected ids from localStorage and keeps them fresh when:
 *  - this tab changes them (custom 'curatedUpdated' event)
 *  - another tab changes them ('storage' event)
 *  - the user comes back to the tab (focus / visibilitychange)
 */
export function useDashboardSelection() {
  const [curatedIds, setCuratedIds] = useState<string[]>([])
  const [rejectedIds, setRejectedIds] = useState<string[]>([])
  const [ready, setReady] = useState(false)

  const refresh = useCallback(() => {
    setCuratedIds(storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []))
    setRejectedIds(storage.get<string[]>(STORAGE_KEYS.REJECTED_IDS, []))
    setReady(true)
  }, [])

  useEffect(() => {
    refresh()

    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === STORAGE_KEYS.CURATED_IDS || e.key === STORAGE_KEYS.REJECTED_IDS) refresh()
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }

    window.addEventListener(DASHBOARD_EVENT, refresh)
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener(DASHBOARD_EVENT, refresh)
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  return { curatedIds, rejectedIds, ready, refresh }
}
