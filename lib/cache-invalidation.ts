import { revalidatePath } from 'next/cache'
import { invalidateCache } from '@/lib/server-cache'
import { projectCacheKeys } from '@/lib/cache-keys'

/**
 * Bust every cache layer touched by a project create/update/delete/publish.
 * Shared by the admin API routes and the scheduled-publish cron job.
 */
export async function invalidateProject(slug?: string) {
  await Promise.all(projectCacheKeys(slug).map(invalidateCache))
  // Static /projects/[slug] page + the /explore listing page.
  if (slug) revalidatePath(`/projects/${slug}`)
  revalidatePath('/explore')
  revalidatePath('/sitemap.xml')
}
