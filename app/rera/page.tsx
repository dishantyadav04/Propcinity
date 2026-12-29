import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ReraDossierPortal } from '@/components/rera/ReraDossierPortal'
import { listRecentReraDossiers } from '@/services/rera-dossiers'
import { parseMahaReraNumber } from '@/lib/rera/rera-id'
import { canonicalUrl } from '@/lib/seo'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'MahaRERA Project Check & Statutory Dossier — Propcinity',
  description:
    'Enter any Maharashtra RERA registration number to inspect construction milestones, unit sales, escrow bank, CERSAI charges, statutory documents, complaints, and court cases.',
  alternates: {
    canonical: canonicalUrl('/rera'),
  },
}

export default async function ReraLookupPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const query = await searchParams
  const rawQ = Array.isArray(query.q) ? query.q[0] : query.q ?? (Array.isArray(query.id) ? query.id[0] : query.id)
  const trimmedQ = (rawQ ?? '').trim()

  // If a direct RERA number was supplied via ?q= or ?id=, navigate to its canonical /rera/<id> page.
  const parsedReraId = trimmedQ ? parseMahaReraNumber(trimmedQ) : null
  if (parsedReraId) {
    const rawTab = Array.isArray(query.tab) ? query.tab[0] : query.tab
    const tabQs = rawTab ? `?tab=${encodeURIComponent(rawTab)}` : ''
    redirect(`/rera/${encodeURIComponent(parsedReraId)}${tabQs}`)
  }

  const recentDossiers = await listRecentReraDossiers(6).catch(() => [])

  return (
    <ReraDossierPortal
      initialQuery={trimmedQ}
      recentDossiers={recentDossiers}
    />
  )
}
