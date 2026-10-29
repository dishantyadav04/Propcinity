import { createResourceCache } from '@/lib/client-cache'
import type { Project } from '@/types/project'

// ONE shared in-memory copy of the public project list for Dashboard, Compare,
// Explore and the project page. createResourceCache keeps the TTL of whoever
// creates it first, so the name + TTL live here and nowhere else.
export const PROJECTS_CACHE_TTL_MS = 5 * 60 * 1000
export const projectsCache = createResourceCache<Project[]>('projects:all', PROJECTS_CACHE_TTL_MS)
