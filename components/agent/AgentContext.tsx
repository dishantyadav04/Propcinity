'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { agentFetch } from '@/lib/agent-fetch'

export interface AgentProfile {
  id: string
  name: string
  email: string
  phone: string | null
  canAccessLoan: boolean
  canAccessProperty: boolean
  visibilityScope: 'assigned_only' | 'team_pool'
}

export interface AgentSummary {
  property: {
    active: number
    overdue: number
    uncontacted: number
    upcomingVisits: number
    unassignedPool: number
  } | null
  loan: {
    openApplications: number
    documentsPending: number
    sanctioned: number
    activeCallbacks: number
    unassignedApplications: number
    unassignedCallbacks: number
  } | null
}

interface AgentContextValue {
  agent: AgentProfile | null
  summary: AgentSummary | null
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
}

const AgentContext = createContext<AgentContextValue>({
  agent: null,
  summary: null,
  loading: true,
  error: null,
  refresh: async () => {},
})

export function AgentProvider({ children }: { children: React.ReactNode }) {
  const [agent, setAgent] = useState<AgentProfile | null>(null)
  const [summary, setSummary] = useState<AgentSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const res = await agentFetch('/api/agent/me', { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not load agent profile')
      setAgent(data.agent ?? null)
      setSummary(data.summary ?? null)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load agent profile')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  return (
    <AgentContext.Provider value={{ agent, summary, loading, error, refresh }}>
      {children}
    </AgentContext.Provider>
  )
}

export function useAgent() {
  return useContext(AgentContext)
}
