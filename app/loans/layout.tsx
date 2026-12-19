import type { ReactNode } from 'react'
import LoansSubnav from '@/components/loans/LoansSubnav'

export default function LoansLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--background)]">
      <LoansSubnav />
      {children}
    </div>
  )
}
