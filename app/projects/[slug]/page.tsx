import { notFound } from 'next/navigation'
import { getProjectBySlugCached, getPublishedProjectSlugs, getPublishedProjectsCached } from '@/services/projects'
import { getReraDossiersByIds } from '@/services/rera-dossiers'
import { collectProjectReraIds } from '@/lib/rera/summary'
import { scheduleReraPrewarm } from '@/lib/rera/auto-prewarm'
import { computeBenchmark } from '@/lib/price-benchmark'
import type { ReraProjectDossier } from '@/lib/rera/types'
import ProjectDetailClient from '@/components/property/ProjectDetailClient'
import ProjectViewTracker from '@/components/projects/ProjectViewTracker'

export async function generateStaticParams() {
  const slugs = await getPublishedProjectSlugs()
  return slugs.map((slug) => ({ slug }))
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const project = await getProjectBySlugCached(slug)
  if (!project) notFound()
  const projectReraIds = collectProjectReraIds(project)
  const [allProjects, initialReraDossiers] = await Promise.all([
    getPublishedProjectsCached(),
    projectReraIds.length > 0
      ? getReraDossiersByIds(projectReraIds).catch(() => ({} as Record<string, ReraProjectDossier>))
      : Promise.resolve({} as Record<string, ReraProjectDossier>),
  ])

  // Crowd-powered 1-day freshness policy for website property pages:
  // inside after(), refreshes any linked RERA ID that is missing or >= 24h old in Supabase.
  if (projectReraIds.length > 0) {
    scheduleReraPrewarm(projectReraIds, { refreshStale: true })
  }

  const benchmark = computeBenchmark(project, allProjects)
  return (
    <>
      <ProjectViewTracker slug={project.slug} />
      <ProjectDetailClient
        project={project}
        benchmark={benchmark}
        initialReraDossiers={initialReraDossiers}
      />
    </>
  )
}
