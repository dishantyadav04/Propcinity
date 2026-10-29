import { getPublishedProjects } from '@/services/projects'
import ExploreClient from '@/components/property/ExploreClient'

// Cookie-free data → /explore can be pre-rendered and cached at the edge, so clicking
// "Explore" is instant instead of waiting for a server render. Admin saves already call
// revalidatePath('/explore'); this is the safety net.
// Uses the direct query (not getPublishedProjectsCached): the Redis helper's no-store
// fetch would opt this page out of static rendering, defeating the ISR below.
export const revalidate = 300

export default async function ExplorePage() {
  const initialProjects = await getPublishedProjects({})
  return <ExploreClient initialProjects={initialProjects} />
}
