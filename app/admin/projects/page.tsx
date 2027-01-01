'use client';

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Project } from "@/types/project";
import Link from "next/link";
import { Plus, Edit, Trash2, ExternalLink, Search, Circle, CircleDot, Copy, Eye, BarChart3 } from "lucide-react";
import { formatINR } from "@/lib/finance-calculations";
import { adminFetch } from '@/lib/admin-fetch';
import { publicSiteUrl } from '@/lib/admin-host';
import { useConfirm } from '@/components/admin/ui/ConfirmDialog';
import ProjectCsvImport from '@/components/admin/ProjectCsvImport';
import { toast } from 'sonner';

export default function AdminProjectsPage() {
  const confirm = useConfirm();
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [cloningId, setCloningId] = useState<string | null>(null);
  const [locationFilter, setLocationFilter] = useState('');
  const [debouncedLocation, setDebouncedLocation] = useState('');
  const limit = 20;

  useEffect(() => {
    if (locationFilter === debouncedLocation) return;
    const t = setTimeout(() => {
      setDebouncedLocation(locationFilter);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [locationFilter, debouncedLocation]);

  const requestKey = `${page}|${debouncedLocation}|${refreshKey}`;
  const isLoading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (debouncedLocation.trim()) params.set('location', debouncedLocation.trim());
    adminFetch(`/api/admin/projects?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Unauthorized');
        const json = await res.json();
        if (cancelled) return;
        setProjects(json.projects || []);
        setTotal(json.total || 0);
      })
      .catch((err) => {
        if (!cancelled) console.error(err);
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(requestKey);
      });
    return () => { cancelled = true; };
  }, [page, debouncedLocation, requestKey]);

  const handleDelete = async (id: string, name: string) => {
    const ok = await confirm({
      title: `Delete "${name}"?`,
      description: 'This permanently removes the project and its data. This cannot be undone.',
      confirmLabel: 'Delete project',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      const res = await adminFetch(`/api/admin/projects?id=${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed');
      setProjects(prev => prev.filter(p => p.id !== id));
      setTotal(prev => prev - 1);
      toast.success('Project deleted');
    } catch {
      toast.error('Failed to delete project. Please try again.');
    }
  };

  const handleTogglePublish = async (id: string, current: boolean) => {
    setTogglingId(id);
    try {
      const res = await adminFetch(`/api/admin/projects?id=${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPublished: !current }),
      });
      if (!res.ok) throw new Error();
      setProjects(prev =>
        prev.map(p => p.id === id ? { ...p, isPublished: !current } : p)
      );
      toast.success(current ? 'Project unpublished' : 'Project published');
    } catch {
      toast.error('Failed to update publish status');
    } finally {
      setTogglingId(null);
    }
  };

  const handleClone = async (id: string) => {
    setCloningId(id);
    try {
      const res = await adminFetch(`/api/admin/projects/${id}/clone`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.id) throw new Error(data.error || 'Clone failed');
      toast.success('Project cloned as a draft');
      router.push(`/projects/${data.id}/edit`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Clone failed');
    } finally {
      setCloningId(null);
    }
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>Projects</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Manage property listings and audit records (<span className="font-mono font-semibold text-[var(--text-primary)]">{total}</span> total)
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <ProjectCsvImport onImported={() => { setPage(1); setRefreshKey((k) => k + 1); }} />
          <Link
            href="/projects/new"
            className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-4 text-sm font-semibold leading-none text-white transition-colors duration-150 hover:bg-[#AD2E00] sm:w-auto"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>New project</span>
          </Link>
        </div>
      </div>

      <div className="relative max-w-xs">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
        <input
          type="text"
          value={locationFilter}
          onChange={(e) => setLocationFilter(e.target.value)}
          placeholder="Filter by location..."
          aria-label="Filter projects by location"
          className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:border-[var(--primary-strong)] focus-visible:outline-none"
        />
      </div>

      <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)]">
              <th className="px-5 py-3 text-xs font-semibold text-[var(--text-secondary)]">Project</th>
              <th className="px-5 py-3 text-xs font-semibold text-[var(--text-secondary)]">Price range</th>
              <th className="px-5 py-3 text-center text-xs font-semibold text-[var(--text-secondary)]">Status</th>
              <th className="px-5 py-3 text-right text-xs font-semibold text-[var(--text-secondary)]">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={4} className="px-5 py-12 text-center text-sm text-[var(--text-muted)]">Loading projects...</td></tr>
            ) : projects.length === 0 ? (
              <tr><td colSpan={4} className="px-5 py-12 text-center text-sm text-[var(--text-muted)]">No projects found.</td></tr>
            ) : projects.map((project) => {
              const configs = project.unitConfigs ?? [];
              const prices = configs.map(u => Number(u.price)).filter(p => p > 0);
              const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
              const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
              return (
                <tr key={project.id} className="border-b border-[var(--border)] transition-colors duration-150 hover:bg-[var(--surface-raised)]/50">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      {project.images?.[0] && (
                        <img src={project.images[0]} alt={project.name} className="h-10 w-10 rounded-[var(--radius-xs)] border border-[var(--border)] object-cover" />
                      )}
                      <div>
                        <p className="text-sm font-bold text-[var(--text-primary)]">{project.name}</p>
                        <p className="text-xs font-medium text-[var(--text-secondary)]">{project.location}</p>
                        <p className="mt-0.5 text-xs capitalize text-[var(--text-muted)]">
                          {project.constructionStatus?.replace(/_/g, ' ') ?? ''} (<span className="font-mono">{project.constructionPercent ?? 0}%</span>)
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <p className="font-mono text-sm font-medium text-[var(--text-secondary)]">
                      {prices.length === 0
                        ? <span className="font-sans text-[var(--text-muted)]">No units</span>
                        : minPrice === maxPrice
                          ? formatINR(minPrice)
                          : `${formatINR(minPrice)} - ${formatINR(maxPrice)}`
                      }
                    </p>
                  </td>
                  <td className="px-5 py-3.5 text-center">
                    <button
                      type="button"
                      onClick={() => handleTogglePublish(project.id, project.isPublished)}
                      disabled={togglingId === project.id}
                      className={`rounded-[var(--radius-xs)] px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                        project.isPublished
                          ? 'bg-[var(--success-light)] text-[var(--success)] hover:bg-[var(--success-light)]/80'
                          : 'bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:bg-[var(--border)]'
                      } disabled:opacity-50`}
                    >
                      {togglingId === project.id ? (
                        '...'
                      ) : project.isPublished ? (
                        <span className="inline-flex items-center gap-1.5">
                          <CircleDot className="h-3 w-3" aria-hidden="true" /> Live
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5">
                          <Circle className="h-3 w-3" aria-hidden="true" /> Draft
                        </span>
                      )}
                    </button>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex justify-end gap-1">
                      <Link
                        href={`/projects/${project.id}/preview`}
                        target="_blank"
                        aria-label={`Preview ${project.name}`}
                        title="Preview"
                        className="rounded-[var(--radius-xs)] p-2 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)]">
                        <Eye className="h-4 w-4" />
                      </Link>
                      {project.isPublished && (
                        <a
                          href={publicSiteUrl(`/projects/${project.slug}`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`View live page for ${project.name}`}
                          className="rounded-[var(--radius-xs)] p-2 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)]">
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleClone(project.id)}
                        disabled={cloningId === project.id}
                        aria-label={`Clone ${project.name}`}
                        title="Clone as draft"
                        className="rounded-[var(--radius-xs)] p-2 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)] disabled:opacity-40">
                        <Copy className="h-4 w-4" />
                      </button>
                      <Link
                        href={`/projects/${project.id}/analytics`}
                        aria-label={`Analytics for ${project.name}`}
                        title="Analytics"
                        className="rounded-[var(--radius-xs)] p-2 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)]">
                        <BarChart3 className="h-4 w-4" />
                      </Link>
                      <Link
                        href={`/projects/${project.id}/edit`}
                        aria-label={`Edit ${project.name}`}
                        className="rounded-[var(--radius-xs)] p-2 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)]">
                        <Edit className="h-4 w-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDelete(project.id, project.name)}
                        aria-label={`Delete ${project.name}`}
                        className="rounded-[var(--radius-xs)] p-2 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--danger-light)] hover:text-[var(--danger)]">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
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
