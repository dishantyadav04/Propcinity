import type { Metadata } from 'next'
import AgentLayoutClient from '@/components/agent/AgentLayoutClient'

export const metadata: Metadata = {
  title: 'Agent Portal | Propcinity',
  robots: { index: false, follow: false },
}

export default function AgentLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <AgentLayoutClient>{children}</AgentLayoutClient>
}
