import { Suspense } from 'react'
import LoanDeskClient from '@/components/agent/LoanDeskClient'

export default function AgentLoanPage() {
  return (
    <Suspense fallback={null}>
      <LoanDeskClient />
    </Suspense>
  )
}
