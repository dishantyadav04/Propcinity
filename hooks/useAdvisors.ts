'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { adminFetch } from '@/lib/admin-fetch'
import type { Advisor } from '@/types/admin-lead'

const EMPTY: Advisor[] = []
let advisors: Advisor[] = EMPTY
let loaded = false
let inFlight: Promise<void> | null = null
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

export async function loadAdvisors(force = false): Promise<void> {
  if (loaded && !force) return
  if (inFlight) return inFlight

  inFlight = (async () => {
    try {
      const res = await adminFetch('/api/admin/advisors')
      if (!res.ok) return
      const data = await res.json() as { advisors?: Advisor[] }
      advisors = data.advisors ?? EMPTY
      loaded = true
      emit()
    } catch {
      // Advisor data is optional; the UI falls back to "Unassigned".
    } finally {
      inFlight = null
    }
  })()

  return inFlight
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useAdvisors(): Advisor[] {
  const list = useSyncExternalStore(subscribe, () => advisors, () => EMPTY)
  useEffect(() => {
    void loadAdvisors()
  }, [])
  return list
}
