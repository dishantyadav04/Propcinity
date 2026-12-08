import type { Metadata } from 'next'
import { requireAdvisor } from '@/lib/advisor-auth'
import AdvisorSidebar from '@/components/advisor/AdvisorSidebar'
import AdvisorTopbar from '@/components/advisor/AdvisorTopbar'

export const metadata: Metadata = {
  title: 'Advisor Workspace | Propcinity',
  robots: { index: false, follow: false },
}

export default async function AdvisorLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdvisor()
  return (
    <div className="min-h-dvh bg-[var(--background)] md:grid md:grid-cols-[240px_1fr]">
      <AdvisorSidebar staffRole={session.staffRole} name={session.name} />
      <div className="flex min-w-0 flex-col">
        <AdvisorTopbar name={session.name} />
        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  )
}
