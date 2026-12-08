import type { Metadata } from 'next'
import { getPublishedProjectsCached } from '@/services/projects'
import { MOCK_PROJECTS } from '@/lib/mock-data'
import DecisionRoomClient from '@/components/decision-room/DecisionRoomClient'

export const metadata: Metadata = {
  title: 'Decision Room — Side-by-Side Comparison | Propcinity Consulting',
  description: 'Compare up to 3 shortlisted Pune projects side by side with verdict reasons, locality risks, and advisor guidance.',
  robots: { index: false, follow: false },
}

export default async function DecisionRoomPage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>
}) {
  const { ids } = await searchParams
  const selectedIds = (ids ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const isPlaceholder = !supabaseUrl || supabaseUrl.includes('placeholder.supabase.co')
  const dbProjects = isPlaceholder ? [] : await getPublishedProjectsCached().catch(() => [])
  const projects = dbProjects.length > 0 ? dbProjects : MOCK_PROJECTS
  return <DecisionRoomClient projects={projects} selectedIds={selectedIds} />
}
