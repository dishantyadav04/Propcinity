import { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { resolveSlugRedirect } from '@/services/slug-redirects'
import Script from 'next/script'
import Link from 'next/link'
import { getBlogBySlugCached, getRelatedBlogs, getAllPublishedBlogSlugs } from '@/services/blogs'
import { ArrowLeft, Calendar, ChevronDown, Clock, User, Tag } from 'lucide-react'
import ShareButtons from '@/components/blogs/ShareButtons'

// Cookie-free reads -> the page can be cached (ISR) instead of rendering per request
export const revalidate = 300
export const dynamicParams = true

export async function generateStaticParams() {
  const slugs = await getAllPublishedBlogSlugs()
  return slugs.map((slug) => ({ slug }))
}

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://propcinity.in'
// Static 1200x630 fallback used when a post has neither an OG nor a cover image.
const DEFAULT_OG_IMAGE = `${SITE_URL}/og-default.png`

function absoluteImageUrl(src?: string | null): string | null {
  if (!src) return null
  if (/^https?:\/\//i.test(src)) return src
  return `${SITE_URL}${src.startsWith('/') ? '' : '/'}${src}`
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const blog = await getBlogBySlugCached(slug)
  if (!blog) return {}

  const title = blog.metaTitle || blog.title
  const description = blog.metaDescription || blog.excerpt || undefined
  // Priority: explicit OG image -> the blog's own cover image -> site default.
  const ogImg =
    absoluteImageUrl(blog.ogImage) ??
    absoluteImageUrl(blog.coverImage) ??
    DEFAULT_OG_IMAGE
  const publishedTime = blog.publishedAt || undefined

  return {
    metadataBase: new URL(SITE_URL),
    title: `${title} — Propcinity Blog`,
    description,
    alternates: {
      canonical: blog.canonicalUrl || `${SITE_URL}/blogs/${blog.slug}`,
    },
    openGraph: {
      title,
      description,
      type: 'article',
      url: `${SITE_URL}/blogs/${blog.slug}`,
      publishedTime,
      images: [{ url: ogImg, width: 1200, height: 630, alt: blog.title }],
      authors: [blog.authorName],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImg],
    },
  }
}

export default async function BlogDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const blog = await getBlogBySlugCached(slug)
  if (!blog) {
    const target = await resolveSlugRedirect('blog', slug)
    if (target && target !== slug) permanentRedirect(`/blogs/${target}`)
    notFound()
  }

  const related = await getRelatedBlogs(blog.id, blog.category, 3)

  // Schema definitions
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blogs` },
      { '@type': 'ListItem', position: 3, name: blog.title, item: `${SITE_URL}/blogs/${blog.slug}` },
    ],
  }

  const blogPostingSchema = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: blog.metaTitle || blog.title,
    image: blog.ogImage || blog.coverImage || undefined,
    author: {
      '@type': 'Person',
      name: blog.authorName,
    },
    publisher: {
      '@type': 'Organization',
      name: 'Propcinity',
    },
    datePublished: blog.publishedAt,
    dateModified: blog.updatedAt,
    description: blog.metaDescription || blog.excerpt || undefined,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `${SITE_URL}/blogs/${blog.slug}`,
    },
  }

  const publishedDate = blog.publishedAt
    ? new Date(blog.publishedAt).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : ''

  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* JSON-LD schema */}
      <Script
        id="blog-breadcrumb-schema"
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbSchema).replace(/</g, '\\u003c'),
        }}
      />
      <Script
        id="blog-posting-schema"
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(blogPostingSchema).replace(/</g, '\\u003c'),
        }}
      />
      {blog.faqJsonld && blog.faqJsonld.length > 0 && (
        <Script
          id="blog-faq-schema"
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: blog.faqJsonld.map((item) => ({
                '@type': 'Question',
                name: item.question,
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: item.answer,
                },
              })),
            }).replace(/</g, '\\u003c'),
          }}
        />
      )}

      {/* Architectural editorial article header */}
      <header className="architectural-grid border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-12">
          <Link
            href="/blogs"
            className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All Posts
          </Link>

          <div className="space-y-4">
            {blog.category && (
              <div>
                <Link
                  href={`/blogs?category=${encodeURIComponent(blog.category)}`}
                  className="inline-block rounded-[var(--radius-xs)] bg-[var(--primary-light)] px-2.5 py-1 text-xs font-semibold text-[var(--primary-strong)] transition-colors duration-150 hover:bg-[var(--primary)]/15"
                >
                  {blog.category}
                </Link>
              </div>
            )}

            <h1
              className="text-3xl font-bold leading-tight tracking-tight text-[var(--text-primary)] sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {blog.title}
            </h1>

            {blog.excerpt && (
              <p className="text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
                {blog.excerpt}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-muted)]">
              <div className="flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                <span className="font-semibold text-[var(--text-primary)]">{blog.authorName}</span>
              </div>
              {publishedDate && (
                <div className="flex items-center gap-1.5 font-mono">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{publishedDate}</span>
                </div>
              )}
              {blog.readingTimeMinutes && (
                <div className="flex items-center gap-1.5 font-mono">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{blog.readingTimeMinutes} min read</span>
                </div>
              )}
            </div>

            {(blog.tags?.length ?? 0) > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <Tag className="mr-1 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                {blog.tags.map((t) => (
                  <span
                    key={t}
                    className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Cover image */}
      {blog.coverImage && (
        <div className="mx-auto max-w-4xl px-4 pt-8 sm:px-6 sm:pt-10">
          <div className="w-full overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-raised)] shadow-[var(--shadow-sm)]">
            {/* Natural aspect ratio, never cropped so text baked into cover images stays visible */}
            <img
              src={blog.coverImage}
              alt={blog.coverImageAlt || blog.title}
              className="mx-auto block h-auto max-h-[70vh] w-full object-contain"
            />
          </div>
        </div>
      )}

      <article className="long-form mx-auto max-w-3xl px-4 py-10 sm:px-6">
        {/* Content */}
        <div
          className="blog-content nums-proportional prose prose-lg max-w-none border-b border-[var(--border)] pb-12
            [&_h1]:mt-12 [&_h1]:mb-4 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-[var(--text-primary)]
            [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[var(--text-primary)]
            [&_h3]:mt-8 [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:text-[var(--text-primary)]
            [&_p]:my-4 [&_p]:leading-relaxed [&_p]:text-[var(--text-secondary)]
            [&_blockquote]:my-6 [&_blockquote]:rounded-r-[var(--radius-xs)] [&_blockquote]:border-l-4 [&_blockquote]:border-[var(--primary)] [&_blockquote]:bg-[var(--surface)] [&_blockquote]:px-5 [&_blockquote]:py-4
            [&_blockquote_p]:italic [&_blockquote_p]:text-[var(--text-secondary)]
            [&_code]:rounded-[var(--radius-xs)] [&_code]:bg-[var(--surface-raised)] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-sm [&_code]:text-[var(--primary-strong)]
            [&_pre]:my-6 [&_pre]:overflow-x-auto [&_pre]:rounded-[var(--radius-sm)] [&_pre]:bg-[var(--surface-dark)] [&_pre]:p-5 [&_pre]:text-[var(--text-inverse)]
            [&_table]:my-6 [&_table]:w-full [&_table]:border-collapse [&_table]:text-sm
            [&_th]:border [&_th]:border-[var(--border)] [&_th]:bg-[var(--surface-raised)] [&_th]:p-3 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:text-[var(--text-primary)]
            [&_td]:border [&_td]:border-[var(--border)] [&_td]:p-3 [&_td]:text-[var(--text-secondary)]
            [&_a]:font-semibold [&_a]:text-[var(--primary-strong)] [&_a]:underline
            [&_img]:my-6 [&_img]:max-w-full [&_img]:rounded-[var(--radius-sm)]
            [&_hr]:my-8 [&_hr]:border-[var(--border)]
            [&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:text-[var(--text-secondary)]
            [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:text-[var(--text-secondary)]
            [&_li]:my-1.5 [&_li]:leading-relaxed
            [&_iframe]:my-6 [&_iframe]:aspect-video [&_iframe]:w-full [&_iframe]:rounded-[var(--radius-sm)]
          "
          dangerouslySetInnerHTML={{ __html: blog.contentHtml }}
        />

        {/* FAQ accordion */}
        {blog.faqJsonld && blog.faqJsonld.length > 0 && (
          <section className="mt-12 border-b border-[var(--border)] pb-12">
            <h2
              className="mb-6 text-xl font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Frequently Asked Questions
            </h2>
            <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]">
              {blog.faqJsonld.map((item, i) => (
                <details key={i} className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 transition-colors duration-150 select-none hover:bg-[var(--background)]">
                    <h3 className="pr-4 text-sm font-semibold text-[var(--text-primary)]">
                      {item.question}
                    </h3>
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center text-[var(--text-muted)] transition-transform duration-150 group-open:rotate-180">
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </summary>
                  <div className="border-t border-[var(--border)] bg-[var(--background)]/50 px-5 py-4 text-sm leading-relaxed text-[var(--text-secondary)] whitespace-pre-line">
                    {item.answer}
                  </div>
                </details>
              ))}
            </div>
          </section>
        )}

        {/* Share */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] py-7">
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            Share this article
          </span>
          <ShareButtons title={blog.title} slug={blog.slug} />
        </div>

        {/* Related posts */}
        {related.length > 0 && (
          <section className="mt-12">
            <h2
              className="mb-6 text-xl font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Related Posts
            </h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {related.map((r) => (
                <Link
                  key={r.id}
                  href={`/blogs/${r.slug}`}
                  className="card-hover group block overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]"
                >
                  {r.coverImage && (
                    <div className="relative aspect-[1200/630] w-full overflow-hidden border-b border-[var(--border)] bg-[var(--surface-raised)]">
                      <img
                        src={r.coverImage}
                        alt={r.coverImageAlt || r.title}
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                  )}
                  <div className="p-4">
                    <h3
                      className="line-clamp-2 text-sm font-bold text-[var(--text-primary)] transition-colors duration-150 group-hover:text-[var(--primary-strong)]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {r.title}
                    </h3>
                    <p className="mt-2 font-mono text-xs text-[var(--text-muted)]">
                      {r.readingTimeMinutes || '?'} min read
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Footer CTA */}
        <div className="mt-14 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface-dark)] p-8 text-center text-[var(--text-inverse)] shadow-[var(--shadow)] sm:p-10">
          <p className="font-mono text-xs font-medium text-[#B8B3A8]">
            Pune residential advisory
          </p>
          <h2
            className="mt-2 text-2xl font-bold text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Ready to find your right property?
          </h2>
          <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#D6D2C9]">
            No brokerage. No spam calls. Just verified data and negotiation support from your channel partner.
          </p>
          <div className="mt-6">
            <Link
              href="/explore"
              className="inline-flex items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-6 py-3 text-sm font-semibold text-white shadow-[var(--shadow-primary)] transition-colors duration-150 hover:bg-[#AE2E00]"
            >
              Start Exploring
            </Link>
          </div>
        </div>
      </article>
    </div>
  )
}
