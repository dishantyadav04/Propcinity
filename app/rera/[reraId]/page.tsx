import { cache } from 'react'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getProjectByReraId } from '@/lib/rera/sample-projects'
import { getReraDossier, listRecentReraDossiers } from '@/services/rera-dossiers'
import { findPublishedProjectByReraId } from '@/services/projects'
import { lookupFullProject } from '@/lib/rera/maharera-live'
import { ReraDossierPortal } from '@/components/rera/ReraDossierPortal'
import { DISCLOSURE_TAB_IDS, type DisclosureTabId } from '@/lib/rera/disclosure-tabs'
import { canonicalUrl } from '@/lib/seo'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const getCachedStoredProject = cache((reraId: string) => getReraDossier(reraId))
const getCachedPublishedMatch = cache((reraId: string) => findPublishedProjectByReraId(reraId))

function resolveInitialTab(raw: string | string[] | undefined): DisclosureTabId | undefined {
  const value = (Array.isArray(raw) ? raw[0] : raw ?? '').toLowerCase()
  if (!value) return undefined
  const mapped = value === 'activity' ? 'changelog' : value
  return (DISCLOSURE_TAB_IDS as string[]).includes(mapped)
    ? (mapped as DisclosureTabId)
    : undefined
}

async function resolveProject(reraId: string) {
  const captured = await getCachedStoredProject(reraId)
  if (captured) return { project: captured, error: null as string | null }

  const local = getProjectByReraId(reraId)
  if (local) return { project: local, error: null as string | null }

  try {
    const result = await lookupFullProject(decodeURIComponent(reraId))
    return { project: result.project, error: null as string | null }
  } catch (error) {
    const msg =
      error instanceof Error
        ? error.message
        : `Could not find a MahaRERA project matching "${reraId}".`
    return { project: null, error: msg }
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ reraId: string }>
}): Promise<Metadata> {
  const { reraId } = await params
  const decoded = decodeURIComponent(reraId).trim().toUpperCase()
  const project = (await getCachedStoredProject(decoded)) ?? getProjectByReraId(decoded)
  return {
    title: project
      ? `${project.name} (${project.reraId}) — Propcinity RERA Dossier`
      : `${decoded} — Propcinity RERA Dossier`,
    description: `Maharashtra RERA statutory dossier, construction progress, unit sales, escrow bank, documents, and complaints for ${decoded} on Propcinity.`,
    alternates: {
      canonical: canonicalUrl(`/rera/${encodeURIComponent(project?.reraId ?? decoded)}`),
    },
  }
}

export default async function ReraDossierRoutePage({
  params,
  searchParams,
}: {
  params: Promise<{ reraId: string }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const [{ reraId }, query] = await Promise.all([params, searchParams])
  const decoded = decodeURIComponent(reraId).trim().toUpperCase()
  const initialTab = resolveInitialTab(query.tab)
  const fromExt =
    (Array.isArray(query.from) ? query.from[0] : query.from)?.toLowerCase() === 'ext'

  const publishedProject = await getCachedPublishedMatch(decoded).catch(() => null)

  // When opened from the Chrome extension's "Open / View Full" action and the project
  // is listed on Propcinity.in, route directly to its Propcinity project page RERA section.
  if (fromExt && publishedProject) {
    const qs = new URLSearchParams({ reraId: decoded })
    if (initialTab) qs.set('reraTab', initialTab)
    redirect(`${publishedProject.path}?${qs.toString()}#rera`)
  }

  const [{ project, error }, recentDossiers] = await Promise.all([
    resolveProject(decoded),
    listRecentReraDossiers(6).catch(() => []),
  ])

  const finalPublishedMatch =
    publishedProject ??
    (project ? await getCachedPublishedMatch(project.reraId).catch(() => null) : null)

  return (
    <ReraDossierPortal
      key={project?.reraId ?? decoded}
      initialProject={project}
      initialPropcinityProject={finalPublishedMatch}
      initialQuery={decoded}
      initialTab={initialTab}
      initialError={error}
      recentDossiers={recentDossiers}
    />
  )
}
