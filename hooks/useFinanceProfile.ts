'use client'

import { useCallback, useSyncExternalStore } from 'react'
import {
  clearFinance,
  DEFAULT_FINANCE,
  FINANCE_EVENT,
  FINANCE_SYNC_EVENT,
  isFinanceReady,
  readFinance,
  readFinanceSyncOptIn,
  writeFinance,
  writeFinanceSyncOptIn,
  type StoredFinance,
} from '@/lib/finance-profile'
import { deleteRemoteFinance, pushFinance, scheduleFinancePush } from '@/lib/cloud-sync'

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

function subscribeFinanceSync(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const onChange = () => callback()
  window.addEventListener(FINANCE_SYNC_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(FINANCE_SYNC_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

const subscribeNoop = () => () => {}

/**
 * Shared finance profile (income, EMIs, age, savings...).
 * Lives in localStorage by default; optionally synced to the user's private
 * `user_finance_profiles` row when they opt in.
 */
export function useFinanceProfile() {
  const finance = useSyncExternalStore(subscribeFinance, getClientSnapshot, getServerSnapshot)
  const saveToAccount = useSyncExternalStore(subscribeFinanceSync, readFinanceSyncOptIn, () => false)
  const loaded = useSyncExternalStore(subscribeNoop, () => true, () => false)

  const update = useCallback((patch: Partial<StoredFinance>) => {
    const next = writeFinance(patch)
    if (readFinanceSyncOptIn() && isFinanceReady(next)) {
      scheduleFinancePush()
    }
  }, [])

  const clear = useCallback(async () => {
    const wasSynced = readFinanceSyncOptIn()
    clearFinance()
    writeFinanceSyncOptIn(false)
    if (wasSynced) {
      await deleteRemoteFinance()
    }
  }, [])

  const setSaveToAccount = useCallback(async (enabled: boolean) => {
    writeFinanceSyncOptIn(enabled)
    if (enabled) {
      const current = readFinance()
      if (isFinanceReady(current)) {
        await pushFinance(current)
      }
    } else {
      await deleteRemoteFinance()
    }
  }, [])

  return {
    finance,
    update,
    clear,
    saveToAccount,
    setSaveToAccount,
    loaded,
    ready: loaded && isFinanceReady(finance),
  }
}
