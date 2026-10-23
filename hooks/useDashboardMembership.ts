'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Project } from '@/types/project'
import { storage, STORAGE_KEYS } from '@/lib/storage'
import { createResourceCache } from '@/lib/client-cache'
import { useDashboardSelection } from '@/hooks/useDashboardSelection'
import {
  rankProjectsByIntent,
  getDashboardIds,
  addToDashboard,
  removeFromDashboard,
} from '@/lib/dashboard-list'

// Same cache name as /dashboard and /compare → one shared project list, no extra fetch
const projectsCache = createResourceCache<Project[]>('projects:all', 60 * 1000)

/**
 * For pages that only know about ONE project (project detail, lead sheet):
 * loads the project list + intent, then answers "is this on the Dashboard?"
 * using the exact same rule as /dashboard and /explore.
 */
export function useDashboardMembership() {
  const { curatedIds, rejectedIds, ready: selectionReady } = useDashboardSelection()
  const [projects, setProjects] = useState<Project[]>([])
  const [intent, setIntent] = useState<any>(null)

  useEffect(() => {
    const readIntent = () => setIntent(storage.get<any>(STORAGE_KEYS.USER_INTENT, null))
    readIntent()
    window.addEventListener('focus', readIntent)
    return () => window.removeEventListener('focus', readIntent)
  }, [])

  useEffect(() => {
    const cached = projectsCache.get()
    if (cached) {
      setProjects(cached)
      return
    }
    const controller = new AbortController()
    fetch('/api/projects', { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => {
        const list: Project[] = Array.isArray(data) ? data : []
        projectsCache.set(list)
        setProjects(list)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [])

  const dashboard = useMemo(
    () => getDashboardIds(projects, rankProjectsByIntent(projects, intent), curatedIds, rejectedIds),
    [projects, intent, curatedIds, rejectedIds]
  )

  const ready = selectionReady && projects.length > 0

  const isOnDashboard = useCallback(
    // until the project list has loaded, fall back to the manual list so the button never flickers wrong
    (id: string) => (ready ? dashboard.idSet.has(id) : curatedIds.includes(id)),
    [ready, dashboard, curatedIds]
  )

  /** returns true if the project is now on the Dashboard */
  const toggle = useCallback(
    (id: string): boolean => {
      if (isOnDashboard(id)) {
        removeFromDashboard(id, dashboard.autoIds.includes(id))
        return false
      }
      addToDashboard(id)
      return true
    },
    [isOnDashboard, dashboard]
  )

  return { dashboard, isOnDashboard, toggle, ready }
}
