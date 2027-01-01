'use client';

import { useEffect, useState } from "react";
import { Blog } from "@/types/blog";
import Link from "next/link";
import { Plus, Edit, Trash2, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { adminFetch } from '@/lib/admin-fetch';
import { publicSiteUrl } from '@/lib/admin-host';
import { useConfirm } from '@/components/admin/ui/ConfirmDialog';

export default function AdminBlogsPage() {
  const confirm = useConfirm();
  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const limit = 20;

  const requestKey = `${page}|${refreshKey}`;
  const isLoading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    adminFetch(`/api/admin/blogs?page=${page}&limit=${limit}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Unauthorized');
        const json = await res.json();
        if (cancelled) return;
        setBlogs(json.blogs || []);
        setTotal(json.total || 0);
      })
      .catch((err) => {
        if (!cancelled) console.error(err);
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(requestKey);
      });
    return () => { cancelled = true; };
  }, [page, requestKey]);

  const handleDelete = async (id: string, title: string) => {
    const ok = await confirm({
      title: `Delete "${title}"?`,
      description: 'This permanently removes the blog post. This cannot be undone.',
      confirmLabel: 'Delete post',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      const res = await adminFetch(`/api/admin/blogs/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed');
      toast.success('Blog deleted');
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error('Failed to delete');
    }
  };

  const handleToggleStatus = async (id: string, currentStatus: string) => {
    const newStatus = currentStatus === 'published' ? 'draft' : 'published';
    try {
      const res = await adminFetch(`/api/admin/blogs/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error('Failed');
      toast.success(`Blog ${newStatus === 'published' ? 'published' : 'unpublished'}`);
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error('Failed to update status');
    }
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>Blog posts</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Manage editorial guides and articles (<span className="font-mono font-semibold text-[var(--text-primary)]">{total}</span> total)
          </p>
        </div>
        <Link
          href="/blogs/new"
          className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-4 text-sm font-semibold leading-none text-white transition-colors duration-150 hover:bg-[#AD2E00] sm:w-auto"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>New post</span>
        </Link>
      </div>

      <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)]">
              <th className="px-5 py-3 text-xs font-semibold text-[var(--text-secondary)]">Post</th>
              <th className="px-5 py-3 text-xs font-semibold text-[var(--text-secondary)]">Category</th>
              <th className="px-5 py-3 text-center text-xs font-semibold text-[var(--text-secondary)]">Status</th>
              <th className="px-5 py-3 text-center text-xs font-semibold text-[var(--text-secondary)]">Views</th>
              <th className="px-5 py-3 text-right text-xs font-semibold text-[var(--text-secondary)]">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={5} className="px-5 py-12 text-center text-sm text-[var(--text-muted)]">Loading posts...</td></tr>
            ) : blogs.length === 0 ? (
              <tr><td colSpan={5} className="px-5 py-12 text-center text-sm text-[var(--text-muted)]">No blog posts yet.</td></tr>
            ) : blogs.map((blog) => (
              <tr key={blog.id} className="border-b border-[var(--border)] transition-colors duration-150 hover:bg-[var(--surface-raised)]/50">
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    {blog.coverImage && (
                      <img src={blog.coverImage} alt={blog.title} className="h-10 w-10 rounded-[var(--radius-xs)] border border-[var(--border)] object-cover" />
                    )}
                    <div>
                      <p className="text-sm font-bold text-[var(--text-primary)]">{blog.title}</p>
                      <p className="font-mono text-xs text-[var(--text-muted)]">
                        {blog.publishedAt ? new Date(blog.publishedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'}
                        {' · '}{blog.readingTimeMinutes || '?'} min read
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-5 py-3.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">{blog.category || '-'}</span>
                </td>
                <td className="px-5 py-3.5 text-center">
                  {blog.status === 'scheduled' ? (
                    <span className="inline-flex items-center rounded-[var(--radius-xs)] bg-[var(--warning-light)] px-2.5 py-1 text-xs font-semibold capitalize text-[var(--warning)]">
                      Scheduled
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(blog.id, blog.status)}
                      title={blog.status === 'published' ? 'Click to unpublish' : 'Click to publish'}
                      className={`inline-flex cursor-pointer items-center rounded-[var(--radius-xs)] px-2.5 py-1 text-xs font-semibold capitalize transition-colors duration-150 ${
                        blog.status === 'published'
                          ? 'bg-[var(--success-light)] text-[var(--success)] hover:bg-[var(--success-light)]/80'
                          : 'bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:bg-[var(--border)]'
                      }`}
                    >
                      {blog.status}
                    </button>
                  )}
                </td>
                <td className="px-5 py-3.5 text-center">
                  <span className="font-mono text-xs font-medium text-[var(--text-secondary)]">{blog.viewCount}</span>
                </td>
                <td className="px-5 py-3.5">
                  <div className="flex justify-end gap-1">
                    {blog.status === 'published' && (
                      <a
                        href={publicSiteUrl(`/blogs/${blog.slug}`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`View live post ${blog.title}`}
                        className="rounded-[var(--radius-xs)] p-2 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)]">
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      </a>
                    )}
                    <Link
                      href={`/blogs/${blog.id}/edit`}
                      aria-label={`Edit ${blog.title}`}
                      className="rounded-[var(--radius-xs)] p-2 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)]">
                      <Edit className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      aria-label={`Delete ${blog.title}`}
                      onClick={() => handleDelete(blog.id, blog.title)}
                      className="rounded-[var(--radius-xs)] p-2 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--danger-light)] hover:text-[var(--danger)]">
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="font-mono text-xs text-[var(--text-muted)]">
            Showing {Math.min((page - 1) * limit + 1, total)}-{Math.min(page * limit, total)} of {total}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-raised)] disabled:opacity-40">
              Previous
            </button>
            <button
              type="button"
              onClick={() => setPage(p => p + 1)}
              disabled={page >= totalPages}
              className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-raised)] disabled:opacity-40">
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
