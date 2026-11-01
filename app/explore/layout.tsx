import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Explore Properties — AI-Curated Shortlist',
  description: 'Share your budget and preferences to get AI-curated properties with Match % scores and RERA verification.',
  alternates: {
    canonical: canonicalUrl('/explore'),
  },
}

export default function ExploreLayout({ children }: { children: React.ReactNode }) {
  return children
}
