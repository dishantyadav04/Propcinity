'use client'

import { useEffect, useState } from 'react'
import { storage, STORAGE_KEYS } from '@/lib/storage'
import { createClient } from '@/lib/supabase'

export function useGuestMode() {
  const [isGuest, setIsGuest] = useState<boolean | null>(() => {
    if (typeof window !== 'undefined') {
      const hasOnboarding = storage.get<boolean | null>(STORAGE_KEYS.ONBOARDING_DONE, null);
      if (hasOnboarding === true) return false;
      if (hasOnboarding === false) return true;
    }
    return null;
  });

  useEffect(() => {
    let cancelled = false

    const check = async () => {
      try {
        const supabase = createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          // Check if onboarding is actually complete in the database
          const { data: profile } = await supabase
            .from('user_profiles')
            .select('onboarding_complete')
            .eq('id', user.id)
            .maybeSingle()

          if (profile?.onboarding_complete) {
            storage.set(STORAGE_KEYS.ONBOARDING_DONE, true)
            if (!cancelled) setIsGuest(false)
          } else {
            // Authenticated but hasn't completed onboarding — treat as guest for AI
            storage.set(STORAGE_KEYS.ONBOARDING_DONE, false)
            if (!cancelled) setIsGuest(true)
          }
          return
        }
      } catch {
        // Supabase unavailable — fall through to guest mode
      }

      // Clear stale localStorage flag if session is invalid
      storage.remove(STORAGE_KEYS.ONBOARDING_DONE)
      if (!cancelled) setIsGuest(true)
    }

    check()
    return () => { cancelled = true }
  }, [])

  return {
    isGuest: isGuest === true,
    isRegistered: isGuest === false,
    isChecking: isGuest === null,
    isOnboardingPending: isGuest === true && typeof window !== 'undefined' &&
      storage.get<boolean | null>(STORAGE_KEYS.ONBOARDING_DONE, null) === false,
  }
}
