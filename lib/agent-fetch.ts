'use client'

import { toast } from 'sonner'

export async function agentFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const res = await fetch(input, { credentials: 'include', ...init })

  if (res.status === 401 && typeof window !== 'undefined') {
    if (
      window.location.pathname.startsWith('/login') ||
      window.location.pathname.startsWith('/setup') ||
      window.location.pathname.startsWith('/agent/login') ||
      window.location.pathname.startsWith('/agent/setup')
    ) {
      throw new Error('Unauthorized')
    }
    const KEY = 'agent_401_redirects'
    let recent: number[] = []
    try {
      const now = Date.now()
      recent = (JSON.parse(sessionStorage.getItem(KEY) || '[]') as number[]).filter(
        (t) => now - t < 15000,
      )
      if (recent.length < 2) sessionStorage.setItem(KEY, JSON.stringify([...recent, now]))
    } catch {}
    if (recent.length >= 2) throw new Error('Unauthorized — redirect loop stopped')
    toast.error('Your session expired — please sign in again.')
    const from = window.location.pathname + window.location.search
    window.location.replace(`/login?from=${encodeURIComponent(from)}`)
    throw new Error('Unauthorized — redirecting to login')
  }

  return res
}
