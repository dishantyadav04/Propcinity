import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Blog — Propcinity',
  description: 'Expert guides, neighborhood insights, and homebuying advice — from your buyer-side channel partner.',
  alternates: {
    canonical: canonicalUrl('/blogs'),
  },
}

export default function BlogsLayout({ children }: { children: React.ReactNode }) {
  return children
}
