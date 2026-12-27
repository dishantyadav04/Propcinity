import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Explore Projects in Pune',
  description: 'Browse verified Pune residential projects with plain brief fit checks, all-in pricing, and MahaRERA status.',
  alternates: {
    canonical: canonicalUrl('/explore'),
  },
}

export default function ExploreLayout({ children }: { children: React.ReactNode }) {
  return children
}
