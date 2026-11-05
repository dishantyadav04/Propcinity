'use client'

import { toast } from 'sonner'

export const ACTING_AS_KEY = 'admin_acting_as'

/** Advisor id stored in this browser, used for assignment + activity attribution. */
export function getActingAs(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(ACTING_AS_KEY)
  } catch {
    return null
  }
}

export function setActingAs(id: string | null): void {
  if (typeof window === 'undefined') return
  try {
    if (id) window.localStorage.setItem(ACTING_AS_KEY, id)
    else window.localStorage.removeItem(ACTING_AS_KEY)
  } catch {
    // Private mode or blocked storage: attribution falls back to "Admin".
  }
  window.dispatchEvent(new Event('admin:actor'))
}

export async function adminFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers)
  const actor = getActingAs()
  if (actor && !headers.has('x-admin-actor')) headers.set('x-admin-actor', actor)

  const res = await fetch(input, { credentials: 'include', ...init, headers })

  if (res.status === 401 && typeof window !== 'undefined') {
    if (window.location.pathname.startsWith('/admin/login')) {
      throw new Error('Unauthorized')
    }
    toast.error('Your session expired — signing you back in.')
    const from = window.location.pathname + window.location.search
    window.location.replace(`/admin/login?from=${encodeURIComponent(from)}`)
    throw new Error('Unauthorized — redirecting to login')
  }

  return res
}
