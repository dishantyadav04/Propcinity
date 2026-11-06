'use client'

import { useSyncExternalStore } from 'react'
import { adminFetch } from '@/lib/admin-fetch'

export type AdminCounts = {
  leadsAttention: number
  leadsNew: number
  leadsOverdue: number
  unreadContact: number
}

const EMPTY: AdminCounts = { leadsAttention: 0, leadsNew: 0, leadsOverdue: 0, unreadContact: 0 }

let snapshot: AdminCounts = EMPTY
let started = false
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

async function load() {
  if (typeof document !== 'undefined' && document.hidden) return
  try {
    const res = await adminFetch('/api/admin/counts')
    if (!res.ok) return
    const data = await res.json() as Partial<AdminCounts>
    const next: AdminCounts = {
      leadsAttention: Number(data.leadsAttention) || 0,
      leadsNew: Number(data.leadsNew) || 0,
      leadsOverdue: Number(data.leadsOverdue) || 0,
      unreadContact: Number(data.unreadContact) || 0,
    }
    if (
      next.leadsAttention !== snapshot.leadsAttention ||
      next.leadsNew !== snapshot.leadsNew ||
      next.leadsOverdue !== snapshot.leadsOverdue ||
      next.unreadContact !== snapshot.unreadContact
    ) {
      snapshot = next
      emit()
    }
  } catch {
    // Badge counts are non-critical; keep the last value.
  }
}

function start() {
  if (started || typeof window === 'undefined') return
  started = true
  void load()
  setInterval(() => { void load() }, 60_000)
  window.addEventListener('focus', () => { void load() })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void load()
  })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  start()
  return () => { listeners.delete(listener) }
}

function getSnapshot() {
  return snapshot
}

/** Sidebar and header share this one poller. */
export function useAdminCounts(): AdminCounts {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY)
}

export function refreshAdminCounts() {
  void load()
}
