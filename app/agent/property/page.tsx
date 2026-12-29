import { Suspense } from 'react'
import PropertyDeskClient from '@/components/agent/PropertyDeskClient'

export default function AgentPropertyPage() {
  return (
    <Suspense fallback={null}>
      <PropertyDeskClient />
    </Suspense>
  )
}
