'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase'

export interface CaseMessage {
  id: string
  case_id: string
  sender_type: 'buyer' | 'advisor' | 'ai'
  sender_id?: string | null
  body: string
  created_at: string
}

export function useCaseMessages(caseId: string | null) {
  const supabase = useMemo(() => createClient(), [])
  const [messages, setMessages] = useState<CaseMessage[]>([])
  const [loading, setLoading] = useState(Boolean(caseId))

  useEffect(() => {
    if (!caseId) return
    let active = true

    supabase
      .from('case_messages')
      .select('*')
      .eq('case_id', caseId)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (!active) return
        setMessages((data as CaseMessage[]) ?? [])
        setLoading(false)
      })

    const channel = supabase
      .channel(`case:${caseId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'case_messages',
          filter: `case_id=eq.${caseId}`,
        },
        (payload) =>
          setMessages((prev) =>
            prev.some((m) => m.id === (payload.new as CaseMessage).id)
              ? prev
              : [...prev, payload.new as CaseMessage],
          ),
      )
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [caseId, supabase])

  return { messages, loading, setMessages }
}
