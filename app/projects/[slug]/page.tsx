import { notFound } from 'next/navigation'
import { getProjectBySlugCached, getPublishedProjectSlugs, getPublishedProjectsCached } from '@/services/projects'
import { computeBenchmark } from '@/lib/price-benchmark'
import { isFeatureEnabled } from '@/lib/feature-flags'
import ProjectDetailClient from '@/components/property/ProjectDetailClient'
import ProjectBriefClient from '@/components/project-brief/ProjectBriefClient'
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
  const allProjects = await getPublishedProjectsCached()
  const benchmark = computeBenchmark(project, allProjects)
  const useConsultingBrief = isFeatureEnabled('shortlist') || isFeatureEnabled('consulting_shell')
  return (
    <>
      <ProjectViewTracker slug={project.slug} />
      {useConsultingBrief ? (
        <ProjectBriefClient project={project} benchmark={benchmark} allProjects={allProjects} />
      ) : (
        <ProjectDetailClient project={project} benchmark={benchmark} />
      )}
    </>
  )
}
