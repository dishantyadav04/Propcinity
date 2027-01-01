'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Blog } from '@/types/blog';
import { Newspaper, Search, ChevronLeft, ChevronRight } from 'lucide-react';

export default function BlogListClient({
  initialBlogs,
  initialTotal,
}: {
  initialBlogs: Blog[];
  initialTotal: number;
}) {
  const [blogs, setBlogs] = useState<Blog[]>(initialBlogs);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('');
  const limit = 12;

  useEffect(() => {
    if (page === 1 && !activeCategory && initialBlogs.length > 0 && initialTotal > 0) {
      // Bypassing initial fetch, already have data
      let active = true;
      queueMicrotask(() => {
        if (!active) return;
        setBlogs(initialBlogs);
        setTotal(initialTotal);
      });
      return () => {
        active = false;
      };
    }

    const controller = new AbortController();
    let cancelled = false;

    const loadBlogs = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setIsLoading(true);
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (activeCategory) params.set('category', activeCategory);

      try {
        const res = await fetch(`/api/blogs?${params}`, { signal: controller.signal });
        const data = await res.json();
        if (cancelled) return;
        setBlogs(data.blogs || []);
        setTotal(data.total || 0);
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          console.error(err);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void loadBlogs();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [page, activeCategory, initialBlogs, initialTotal]);

  const filteredBlogs = blogs.filter(
    (b) => !searchQuery || b.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const categories = [...new Set(blogs.map((b) => b.category).filter(Boolean))] as string[];
  const totalPages = Math.ceil(total / limit);

  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* Architectural editorial header */}
      <header className="architectural-grid border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-6xl px-4 pb-10 pt-10 sm:px-6 sm:pb-12 sm:pt-14">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-3">
              <p className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--primary-strong)]">
                <Newspaper className="h-3.5 w-3.5" aria-hidden="true" />
                Knowledge Hub
              </p>
              <h1
                className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Propcinity Blog
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
                Expert guides, neighborhood insights, and honest homebuying advice for Pune real estate, from your buyer-side channel partner.
              </p>
            </div>
            {total > 0 && (
              <p className="shrink-0 font-mono text-xs font-medium text-[var(--text-muted)]">
                {total} {total === 1 ? 'article' : 'articles'}
              </p>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        {/* Search + category filter bar */}
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <label htmlFor="blog-search-input" className="sr-only">
              Search articles
            </label>
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              id="blog-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search posts..."
              className="w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25"
            />
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter posts by category">
            <button
              type="button"
              onClick={() => {
                setActiveCategory('');
                setPage(1);
              }}
              className={`rounded-[var(--radius-xs)] border px-3 py-2 text-xs font-semibold transition-colors duration-150 ${
                !activeCategory
                  ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-[var(--text-inverse)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
              }`}
            >
              All
            </button>
            {categories.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => {
                  setActiveCategory(c === activeCategory ? '' : c);
                  setPage(1);
                }}
                className={`rounded-[var(--radius-xs)] border px-3 py-2 text-xs font-semibold transition-colors duration-150 ${
                  c === activeCategory
                    ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-[var(--text-inverse)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Articles grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
            {[1, 2, 3, 4, 5, 6].map((slot) => (
              <div
                key={slot}
                className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]"
              >
                <div className="shimmer aspect-[1200/630] w-full" />
                <div className="space-y-3 p-5">
                  <div className="shimmer h-4 w-20 rounded-[var(--radius-xs)]" />
                  <div className="shimmer h-5 w-4/5 rounded-[var(--radius-xs)]" />
                  <div className="shimmer h-4 w-full rounded-[var(--radius-xs)]" />
                  <div className="shimmer h-3 w-1/2 rounded-[var(--radius-xs)]" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredBlogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-6 py-20 text-center">
            <Newspaper className="mb-3 h-10 w-10 text-[var(--text-muted)]" aria-hidden="true" />
            <h2
              className="text-xl font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              No posts yet
            </h2>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              Check back soon for our next article, or clear your current search filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredBlogs.map((blog) => (
              <Link
                key={blog.id}
                href={`/blogs/${blog.slug}`}
                className="card-hover group flex flex-col overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]"
              >
                {blog.coverImage ? (
                  <div className="w-full overflow-hidden border-b border-[var(--border)] bg-[var(--surface-raised)]">
                    <img
                      src={blog.coverImage}
                      alt={blog.coverImageAlt || blog.title}
                      className="block h-auto w-full"
                    />
                  </div>
                ) : (
                  <div className="flex aspect-video w-full items-center justify-center border-b border-[var(--border)] bg-[var(--surface-raised)]">
                    <Newspaper className="h-9 w-9 text-[var(--text-muted)]" aria-hidden="true" />
                  </div>
                )}
                <div className="flex flex-1 flex-col p-5">
                  {blog.category && (
                    <div className="mb-2.5">
                      <span className="inline-block rounded-[var(--radius-xs)] bg-[var(--primary-light)] px-2.5 py-0.5 text-xs font-semibold text-[var(--primary-strong)]">
                        {blog.category}
                      </span>
                    </div>
                  )}
                  <h2
                    className="line-clamp-2 text-base font-bold leading-snug text-[var(--text-primary)] transition-colors duration-150 group-hover:text-[var(--primary-strong)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {blog.title}
                  </h2>
                  {blog.excerpt && (
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {blog.excerpt}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3.5 text-xs text-[var(--text-muted)]">
                    <span className="font-medium text-[var(--text-secondary)]">{blog.authorName}</span>
                    <div className="flex items-center gap-3 font-mono text-[11px]">
                      {blog.publishedAt && (
                        <span>
                          {new Date(blog.publishedAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      )}
                      <span>{blog.readingTimeMinutes || '?'} min read</span>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-12 flex items-center justify-between border-t border-[var(--border)] pt-6">
            <p className="font-mono text-xs text-[var(--text-muted)]">
              Page {page} of {totalPages}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-raised)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={page >= totalPages}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-raised)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
