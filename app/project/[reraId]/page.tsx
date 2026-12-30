import { cache } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getProjectByReraId } from '@/lib/rera/sample-projects'
import { getReraDossier } from '@/services/rera-dossiers'
import { lookupFullProject } from '@/lib/rera/maharera-live'
import { ProjectDossierPage } from '@/components/rera/ProjectDossierPage'
import { DISCLOSURE_TAB_IDS, type DisclosureTabId } from '@/lib/rera/disclosure-tabs'

// Dossiers come from Supabase or a live MahaRERA API fetch, so never serve a stale render.
export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Deduplicate the stored lookup between generateMetadata() and ProjectRoutePage() per request.
const getCachedStoredProject = cache((reraId: string) => getReraDossier(reraId))

async function resolveProject(reraId: string) {
  // Stored snapshots win: they carry the full MahaRERA disclosure set for all tabs.
  const captured = await getCachedStoredProject(reraId)
  if (captured) return captured

  const local = getProjectByReraId(reraId)
  if (local) return local

  // Any other RERA number / view URL: fetch every section from the MahaRERA public API now and
  // persist the complete snapshot so subsequent loads are instant.
  try {
    const result = await lookupFullProject(decodeURIComponent(reraId))
    return result.project
  } catch (error) {
    console.warn(
      `[project/${reraId}] live MahaRERA lookup failed:`,
      error instanceof Error ? error.message : error,
    )
    return null
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ reraId: string }>
}): Promise<Metadata> {
  const { reraId } = await params
  const project = (await getCachedStoredProject(reraId)) ?? getProjectByReraId(reraId)
  return {
    title: project
      ? `${project.name} (${project.reraId}) — Propcinity RERA Dossier`
      : `${reraId} — Propcinity RERA Dossier`,
    description: `Maharashtra RERA project dossier and statutory filing summary for ${reraId} on Propcinity.`,
    alternates: {
      canonical: `/project/${encodeURIComponent(project?.reraId ?? reraId)}`,
    },
  }
}

/** Resolves a ?tab= deep link (used by the Chrome extension) into a valid dossier tab id. */
function resolveInitialTab(raw: string | string[] | undefined): DisclosureTabId | undefined {
  const value = (Array.isArray(raw) ? raw[0] : raw ?? '').toLowerCase()
  if (!value) return undefined
  const mapped = value === 'activity' ? 'changelog' : value
  return (DISCLOSURE_TAB_IDS as string[]).includes(mapped)
    ? (mapped as DisclosureTabId)
    : undefined
}

export default async function ProjectRoutePage({
  params,
  searchParams,
}: {
  params: Promise<{ reraId: string }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const [{ reraId }, query] = await Promise.all([params, searchParams])
  const project = await resolveProject(reraId)
  if (!project) notFound()
  const initialTab = resolveInitialTab(query.tab)
  // Keyed by RERA ID so client state (search box, tabs, filters) resets when navigating
  // between projects through the sample-project switcher.
  return (
    <ProjectDossierPage
      key={project.reraId}
      initialProject={project}
      initialTab={initialTab}
    />
  )
}
