import type { Metadata } from 'next'
import { getPublishedProjectsCached } from '@/services/projects'
import { MOCK_PROJECTS } from '@/lib/mock-data'
import ShortlistClient from '@/components/shortlist/ShortlistClient'

export const revalidate = 120

export const metadata: Metadata = {
  title: 'Your Curated Shortlist | Propcinity Consulting',
  description: 'Review your top 5 to 10 Pune projects with fit scores, watch-outs, and all-in costs.',
  robots: { index: false, follow: false },
}

export default async function ShortlistPage() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const isPlaceholder = !supabaseUrl || supabaseUrl.includes('placeholder.supabase.co')
  const dbProjects = isPlaceholder ? [] : await getPublishedProjectsCached().catch(() => [])
  const projects = dbProjects.length > 0 ? dbProjects : MOCK_PROJECTS
  return <ShortlistClient projects={projects} />
}
