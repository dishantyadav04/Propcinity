'use client';

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Project } from "@/types/project";
import Link from "next/link";
import { Plus, Edit, Trash2, ExternalLink, Search, Circle, CircleDot, Copy, Eye, BarChart3 } from "lucide-react";
import { formatINR } from "@/lib/finance-calculations";
import { adminFetch } from '@/lib/admin-fetch';
import { useConfirm } from '@/components/admin/ui/ConfirmDialog';
import ProjectCsvImport from '@/components/admin/ProjectCsvImport';
import HousieyExtensionImport from '@/components/admin/HousieyExtensionImport';
import { toast } from 'sonner';

export default function AdminProjectsPage() {
  const confirm = useConfirm();
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [cloningId, setCloningId] = useState<string | null>(null);
  const [locationFilter, setLocationFilter] = useState('');
  const [debouncedLocation, setDebouncedLocation] = useState('');
  const limit = 20;

  useEffect(() => {
    const t = setTimeout(() => setDebouncedLocation(locationFilter), 300);
    return () => clearTimeout(t);
  }, [locationFilter]);

  const loadProjects = async (pageNum: number, location: string) => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({ page: String(pageNum), limit: String(limit) });
      if (location.trim()) params.set('location', location.trim());
      const res = await adminFetch(`/api/admin/projects?${params.toString()}`);
      if (!res.ok) throw new Error('Unauthorized');
      const json = await res.json();
      setProjects(json.projects || []);
      setTotal(json.total || 0);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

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
      router.push(`/admin/projects/${data.id}/edit`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Clone failed');
    } finally {
      setCloningId(null);
    }
  };

  useEffect(() => {
    setPage(1);
  }, [debouncedLocation]);

  useEffect(() => {
    loadProjects(page, debouncedLocation);
  }, [page, debouncedLocation]);

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>Projects</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">Manage your property listings and data · {total} total</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <HousieyExtensionImport onImported={() => loadProjects(1, debouncedLocation)} />
          <ProjectCsvImport onImported={() => loadProjects(1, debouncedLocation)} />
          <Link
            href="/admin/projects/new"
            className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius)] bg-[var(--primary)] px-5 text-sm font-bold leading-none text-white transition-[opacity,transform] hover:opacity-90 active:scale-[0.98] sm:w-auto"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>New Project</span>
          </Link>
        </div>
      </div>

      <div className="relative max-w-xs">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
        <input
          type="text"
          value={locationFilter}
          onChange={(e) => setLocationFilter(e.target.value)}
          placeholder="Filter by location..."
          className="w-full pl-9 pr-3 py-2 bg-[var(--surface-raised)] border border-[var(--border)]
            rounded-[var(--radius-xs)] text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus:border-[var(--primary)]"
        />
      </div>

      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)]">
              <th className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-[var(--text-muted)]">Project</th>
              <th className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-[var(--text-muted)]">Price Range</th>
              <th className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-[var(--text-muted)] text-center">Status</th>
              <th className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-[var(--text-muted)] text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={4} className="px-6 py-12 text-center text-[var(--text-muted)]">Loading...</td></tr>
            ) : projects.length === 0 ? (
              <tr><td colSpan={4} className="px-6 py-12 text-center text-[var(--text-muted)]">No projects found.</td></tr>
            ) : projects.map((project) => {
              const configs = project.unitConfigs ?? [];
              const prices = configs.map((u: any) => Number(u.price)).filter(p => p > 0);
              const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
              const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
              return (
                <tr key={project.id} className="border-b border-[var(--border)] hover:bg-[var(--surface-raised)]/50 transition-all">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      {project.images?.[0] && (
                        <img src={project.images[0]} alt={project.name} className="w-10 h-10 rounded-lg object-cover border border-[var(--border)]" />
                      )}
                      <div>
                        <p className="text-sm font-bold text-[var(--text-primary)]">{project.name}</p>
                        <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider">{project.location}</p>
                        <p className="text-xs text-[var(--text-muted)] capitalize mt-0.5">
                          {project.constructionStatus?.replace(/_/g, ' ') ?? ''} · {project.constructionPercent ?? 0}%
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-sm font-medium text-[var(--text-secondary)]">
                      {prices.length === 0
                        ? <span className="text-[var(--text-muted)]">No units</span>
                        : minPrice === maxPrice
                          ? formatINR(minPrice)
                          : `${formatINR(minPrice)} – ${formatINR(maxPrice)}`
                      }
                    </p>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <button
                      onClick={() => handleTogglePublish(project.id, project.isPublished)}
                      disabled={togglingId === project.id}
                      className={`text-xs font-bold px-3 py-1 rounded-full transition-all ${
                        project.isPublished
                          ? 'bg-green-100 text-green-700 hover:bg-green-200'
                          : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                      } disabled:opacity-50`}
                    >
                      {togglingId === project.id ? (
                        '…'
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
                  <td className="px-6 py-4">
                    <div className="flex justify-end gap-2">
                      <Link
                        href={`/admin/projects/${project.id}/preview`}
                        target="_blank"
                        aria-label={`Preview ${project.name}`}
                        title="Preview"
                        className="p-2 text-[var(--text-muted)] hover:text-[var(--primary)]">
                        <Eye className="w-4 h-4" />
                      </Link>
                      {project.isPublished && (
                        <Link href={`/projects/${project.slug}`} target="_blank" className="p-2 text-[var(--text-muted)] hover:text-[var(--primary)]">
                          <ExternalLink className="w-4 h-4" />
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => handleClone(project.id)}
                        disabled={cloningId === project.id}
                        aria-label={`Clone ${project.name}`}
                        title="Clone as draft"
                        className="p-2 text-[var(--text-muted)] hover:text-[var(--primary)] disabled:opacity-40">
                        <Copy className="w-4 h-4" />
                      </button>
                      <Link
                        href={`/admin/projects/${project.id}/analytics`}
                        aria-label={`Analytics for ${project.name}`}
                        title="Analytics"
                        className="p-2 text-[var(--text-muted)] hover:text-[var(--primary)]">
                        <BarChart3 className="w-4 h-4" />
                      </Link>
                      <Link href={`/admin/projects/${project.id}/edit`} className="p-2 text-[var(--text-muted)] hover:text-[var(--primary)]">
                        <Edit className="w-4 h-4" />
                      </Link>
                      <button
                        onClick={() => handleDelete(project.id, project.name)}
                        className="p-2 text-[var(--text-muted)] hover:text-[var(--danger)]">
                        <Trash2 className="w-4 h-4" />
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
          <p className="text-xs text-[var(--text-muted)]">
            Showing {Math.min((page - 1) * limit + 1, total)}–{Math.min(page * limit, total)} of {total}
          </p>
          <div className="flex gap-2">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
              className="px-3 py-1.5 text-xs font-bold border border-[var(--border)]
                rounded-[var(--radius-xs)] disabled:opacity-40 hover:bg-[var(--surface-raised)] transition-colors">
              ← Prev
            </button>
            <button onClick={() => setPage(p => p + 1)} disabled={page >= totalPages}
              className="px-3 py-1.5 text-xs font-bold border border-[var(--border)]
                rounded-[var(--radius-xs)] disabled:opacity-40 hover:bg-[var(--surface-raised)] transition-colors">
              Next →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
