'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Project } from '@/types/project'
import type { UserIntent } from '@/types/user'
import { storage, STORAGE_KEYS } from '@/lib/storage'
import { projectsCache } from '@/lib/projects-client-cache'
import { useDashboardSelection } from '@/hooks/useDashboardSelection'
import { useFinanceProfile } from '@/hooks/useFinanceProfile'
import { INTENT_EVENT } from '@/lib/cloud-sync'
import {
  rankProjectsUnified,
  getDashboardIds,
  addToDashboard,
  removeFromDashboard,
} from '@/lib/dashboard-list'

/**
 * For pages that only know about ONE project (project detail, lead sheet):
 * loads the project list + intent + finance profile, then answers "is this on the Dashboard?"
 * using the exact same rule as /dashboard and /explore.
 */
export function useDashboardMembership() {
  const { curatedIds, shortlistedIds, rejectedIds, ready: selectionReady } = useDashboardSelection()
  const { finance, ready: financeReady } = useFinanceProfile()
  const [projects, setProjects] = useState<Project[]>([])
  const [intent, setIntent] = useState<UserIntent | null>(null)

  useEffect(() => {
    let active = true
    const readIntent = () => setIntent(storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null))
    queueMicrotask(() => {
      if (active) readIntent()
    })
    window.addEventListener('focus', readIntent)
    window.addEventListener(INTENT_EVENT, readIntent)
    return () => {
      active = false
      window.removeEventListener('focus', readIntent)
      window.removeEventListener(INTENT_EVENT, readIntent)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const stale = projectsCache.getStale()
    if (stale) {
      queueMicrotask(() => {
        if (!controller.signal.aborted) setProjects(stale.data)
      })
    }
    if (stale && !stale.isStale) return () => controller.abort()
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
    () =>
      getDashboardIds(
        projects,
        rankProjectsUnified(projects, { intent, finance: financeReady ? finance : null }),
        curatedIds,
        rejectedIds
      ),
    [projects, intent, finance, financeReady, curatedIds, rejectedIds]
  )

  const ready = selectionReady && projects.length > 0

  const shortlistedSet = useMemo(() => new Set(shortlistedIds), [shortlistedIds])

  const isShortlisted = useCallback(
    (id: string) => shortlistedSet.has(id),
    [shortlistedSet]
  )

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

  /** Toggles explicit user bookmark/shortlist status without rejecting auto-matches. */
  const toggleShortlist = useCallback(
    (id: string): boolean => {
      if (isShortlisted(id)) {
        removeFromDashboard(id, false)
        return false
      }
      addToDashboard(id)
      return true
    },
    [isShortlisted]
  )

  return { dashboard, isOnDashboard, isShortlisted, toggle, toggleShortlist, ready }
}
