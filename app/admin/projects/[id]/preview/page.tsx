import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Eye } from 'lucide-react'
import ProjectDetailClient from '@/components/property/ProjectDetailClient'
import { adminGetProjectById, getPublishedProjectsCached } from '@/services/projects'
import { computeBenchmark } from '@/lib/price-benchmark'

export const metadata: Metadata = {
  title: 'Project preview | Admin',
  robots: { index: false, follow: false },
}

export default async function AdminProjectPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const project = await adminGetProjectById(id)
  if (!project) notFound()

  const allProjects = await getPublishedProjectsCached().catch(() => [])
  const benchmark = computeBenchmark(project, allProjects)

  return (
    <div>
      <div className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <Eye className="h-4 w-4 shrink-0 text-[var(--primary)]" aria-hidden="true" />
          <span className="truncate font-semibold text-[var(--text-primary)]">{project.name}</span>
          <span className="shrink-0 rounded-full bg-[var(--surface-raised)] px-2 py-0.5 text-xs font-bold text-[var(--text-muted)]">
            {project.isPublished ? 'Live' : 'Draft'}
          </span>
        </div>
        <Link
          href={`/admin/projects/${id}/edit`}
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-strong)] transition-colors duration-150 hover:bg-[var(--primary-light)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to editor
        </Link>
      </div>
      <ProjectDetailClient project={project} benchmark={benchmark} />
    </div>
  )
}
