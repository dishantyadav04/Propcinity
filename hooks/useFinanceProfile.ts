'use client'

import { useCallback, useSyncExternalStore } from 'react'
import {
  DEFAULT_FINANCE,
  FINANCE_EVENT,
  isFinanceReady,
  readFinance,
  writeFinance,
  type StoredFinance,
} from '@/lib/finance-profile'

let cachedJson = JSON.stringify(DEFAULT_FINANCE)
let cachedSnapshot: StoredFinance = DEFAULT_FINANCE

function getClientSnapshot(): StoredFinance {
  const next = readFinance()
  const json = JSON.stringify(next)
  if (json === cachedJson) return cachedSnapshot
  cachedJson = json
  cachedSnapshot = next
  return cachedSnapshot
}

function getServerSnapshot(): StoredFinance {
  return DEFAULT_FINANCE
}

function subscribeFinance(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const onChange = () => callback()
  window.addEventListener(FINANCE_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(FINANCE_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

const subscribeNoop = () => () => {}

/**
 * Shared finance profile (income, EMIs, age, savings...). Lives in localStorage only.
 * Starts from defaults on SSR and hydrates via useSyncExternalStore so server and client markup match.
 */
export function useFinanceProfile() {
  const finance = useSyncExternalStore(subscribeFinance, getClientSnapshot, getServerSnapshot)
  const loaded = useSyncExternalStore(subscribeNoop, () => true, () => false)

  const update = useCallback((patch: Partial<StoredFinance>) => {
    writeFinance(patch)
  }, [])

  return { finance, update, loaded, ready: loaded && isFinanceReady(finance) }
}
