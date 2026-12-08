import type { Metadata } from 'next'
import { getPublishedBlogsCached } from '@/services/blogs'
import BlogListClient from '@/components/blogs/BlogListClient'
import { canonicalUrl } from '@/lib/seo'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Pune Home-Buying Guides & Handbooks | Propcinity',
  description:
    'Plain-language guides on MahaRERA checks, carpet area vs loading, Pune municipal corporations, and loan readiness.',
  alternates: { canonical: canonicalUrl('/guides') },
}

export default async function GuidesPage() {
  const { blogs, total } = await getPublishedBlogsCached(1, 12)
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-8 max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--primary)]">
          Consulting Guides
        </p>
        <h1
          className="mt-2 text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Plain-language Pune buyer handbooks
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
          Practical explainers written to help you ask sharper questions on site visits and read legal paperwork with confidence.
        </p>
      </div>
      <BlogListClient initialBlogs={blogs} initialTotal={total} />
    </div>
  )
}
