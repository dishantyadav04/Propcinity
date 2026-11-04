'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'

type BreadcrumbContextValue = {
  label: string | null
  setLabel: (label: string | null) => void
}

const BreadcrumbContext = createContext<BreadcrumbContextValue | null>(null)

export function BreadcrumbLabelProvider({ children }: { children: React.ReactNode }) {
  const [label, setLabel] = useState<string | null>(null)
  const value = useMemo(() => ({ label, setLabel }), [label])
  return <BreadcrumbContext.Provider value={value}>{children}</BreadcrumbContext.Provider>
}

export function useBreadcrumbValue() {
  return useContext(BreadcrumbContext)
}

/** Detail and edit pages call this so their record name appears in the header. */
export function useBreadcrumbLabel(label: string | null | undefined) {
  const context = useContext(BreadcrumbContext)
  const setLabel = context?.setLabel

  useEffect(() => {
    if (!setLabel) return
    setLabel(label ?? null)
    return () => setLabel(null)
  }, [label, setLabel])
}

/** Renders nothing; lets a server page set the breadcrumb through a client boundary. */
export default function BreadcrumbLabel({ label }: { label: string }) {
  useBreadcrumbLabel(label)
  return null
}
