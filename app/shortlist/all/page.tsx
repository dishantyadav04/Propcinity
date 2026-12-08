import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import ExploreClient from '@/components/property/ExploreClient'
import { getPublishedProjectsCached } from '@/services/projects'
import { MOCK_PROJECTS } from '@/lib/mock-data'

export const revalidate = 120

export const metadata: Metadata = {
  title: 'Browse All Tracked Pune Projects | Propcinity',
  description: 'Secondary catalog search across all tracked Pune residential projects.',
  robots: { index: false, follow: false },
}

export default async function BrowseAllProjectsPage() {
  const dbProjects = await getPublishedProjectsCached().catch(() => [])
  const projects = dbProjects.length > 0 ? dbProjects : MOCK_PROJECTS
  return (
    <div>
      <div className="border-b border-[var(--border)] bg-[var(--surface-raised)]/60 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 text-xs font-semibold text-[var(--text-secondary)]">
          <span>Secondary directory view — prefer your curated top picks for faster decisions.</span>
          <Link href="/shortlist" className="inline-flex shrink-0 items-center gap-1 font-bold text-[var(--primary)] hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to shortlist
          </Link>
        </div>
      </div>
      <ExploreClient initialProjects={projects} />
    </div>
  )
}
