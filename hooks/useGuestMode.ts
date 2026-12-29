'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { storage, STORAGE_KEYS } from '@/lib/storage'
import { tryCreateClient } from '@/lib/supabase'

type StoredFlag = 'done' | 'pending' | 'none'

// Result of the last Supabase check, kept in memory across page navigations and
// shared across every mounted component so pages like /explore (Header + cards)
// issue at most ONE auth.getUser() + user_profiles request instead of N+1.
const VERIFY_REGISTERED_TTL_MS = 5 * 60 * 1000
const VERIFY_GUEST_TTL_MS = 10 * 1000
let lastVerified: { guest: boolean; at: number } | null = null
let inFlightCheck: Promise<boolean> | null = null
let cacheGeneration = 0

const freshVerified = () => {
  if (!lastVerified) return null
  const ttl = lastVerified.guest ? VERIFY_GUEST_TTL_MS : VERIFY_REGISTERED_TTL_MS
  return Date.now() - lastVerified.at < ttl ? lastVerified.guest : null
}

/** Call on sign-out / sign-in so the next check re-validates the session. */
export function resetGuestModeCache() {
  cacheGeneration += 1
  lastVerified = null
  inFlightCheck = null
}

function readLocalFallback(): boolean {
  const local = storage.get<boolean | null>(STORAGE_KEYS.ONBOARDING_DONE, null)
  return local === true ? false : true
}

function runSharedVerification(): Promise<boolean> {
  const cached = freshVerified()
  if (cached !== null) return Promise.resolve(cached)
  if (inFlightCheck) return inFlightCheck

  const generation = cacheGeneration
  const promise: Promise<boolean> = (async (): Promise<boolean> => {
    try {
      const supabase = tryCreateClient()
      if (!supabase) return readLocalFallback()

      const { data: { user }, error: userError } = await supabase.auth.getUser()

      if (!user) {
        if (userError && userError.name !== 'AuthSessionMissingError') {
          return readLocalFallback() // transient (offline, 5xx): keep the stored flag
        }
        storage.remove(STORAGE_KEYS.ONBOARDING_DONE) // genuinely signed out
        if (generation === cacheGeneration) {
          lastVerified = { guest: true, at: Date.now() }
        }
        return true
      }

      const { data: profile, error: profileError } = await supabase
        .from('user_profiles')
        .select('onboarding_complete')
        .eq('id', user.id)
        .maybeSingle()

      if (profileError) {
        return readLocalFallback() // do not overwrite a completed user's flag because a query failed
      }

      if (profile?.onboarding_complete) {
        storage.set(STORAGE_KEYS.ONBOARDING_DONE, true)
        if (generation === cacheGeneration) {
          lastVerified = { guest: false, at: Date.now() }
        }
        return false
      }

      storage.set(STORAGE_KEYS.ONBOARDING_DONE, false)
      if (generation === cacheGeneration) {
        lastVerified = { guest: true, at: Date.now() }
      }
      return true
    } catch {
      return readLocalFallback()
    }
  })()

  inFlightCheck = promise
  void promise.finally(() => {
    if (inFlightCheck === promise) {
      inFlightCheck = null
    }
  })
  return promise
}

function subscribe(cb: () => void) {
  window.addEventListener('storage', cb)
  return () => window.removeEventListener('storage', cb)
}

// Client snapshot: reads localStorage. Only used AFTER hydration.
function getSnapshot(): StoredFlag {
  const v = storage.get<boolean | null>(STORAGE_KEYS.ONBOARDING_DONE, null)
  return v === true ? 'done' : v === false ? 'pending' : 'none'
}

// Server + hydration snapshot: must match what the server rendered.
function getServerSnapshot(): StoredFlag {
  return 'none'
}

export function useGuestMode() {
  const flag = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const [verified, setVerified] = useState<boolean | null>(() => freshVerified()) // result of Supabase check

  const fromStorage: boolean | null =
    flag === 'done' ? false : flag === 'pending' ? true : null
  const isGuest = verified ?? fromStorage

  useEffect(() => {
    let cancelled = false
    const cached = freshVerified()
    if (cached !== null) {
      setVerified(cached)
      return
    }

    void runSharedVerification().then((result) => {
      if (!cancelled) setVerified(result)
    })

    return () => { cancelled = true }
  }, [])

  return {
    isGuest: isGuest === true,
    isRegistered: isGuest === false,
    isChecking: isGuest === null,
    isOnboardingPending: isGuest === true && flag === 'pending',
  }
}
