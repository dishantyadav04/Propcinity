'use client';

import { useEffect, useState } from 'react';
import {
  Plus, Search, Edit2, Trash2, Star, HardHat,
  ChevronRight, Building2, CheckCircle2, XCircle
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/admin-fetch';
import { createResourceCache } from '@/lib/client-cache';
import type { Builder } from '@/types/builder';
import { useConfirm } from '@/components/admin/ui/ConfirmDialog';

const buildersCache = createResourceCache<Builder[]>('admin:builders', 20 * 1000);

export default function BuildersPage() {
  const confirm = useConfirm();
  const [builders, setBuilders] = useState<Builder[]>(buildersCache.get() ?? []);
  const [isLoading, setIsLoading] = useState(buildersCache.get() === null);
  const [search, setSearch] = useState('');

  const load = (opts?: { force?: boolean }) => {
    if (!opts?.force) {
      const cached = buildersCache.get();
      if (cached) {
        setBuilders(cached);
        setIsLoading(false);
        return;
      }
    }
    adminFetch('/api/admin/builders')
      .then(r => r.json())
      .then(d => {
        const list = d.builders || [];
        setBuilders(list);
        buildersCache.set(list);
      })
      .catch(console.error)
      .finally(() => setIsLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleDelete = async (id: string, name: string) => {
    const ok = await confirm({
      title: `Delete builder "${name}"?`,
      description: 'All associated projects will be unlinked from this builder.',
      confirmLabel: 'Delete builder',
      tone: 'danger',
    });
    if (!ok) return;
    const res = await adminFetch(`/api/admin/builders?id=${id}`, { method: 'DELETE' });
    if (res.ok) {
      toast.success('Builder deleted');
      buildersCache.invalidate();
      load({ force: true });
    }
    else toast.error('Failed to delete');
  };

  const filtered = builders.filter(b =>
    b.name.toLowerCase().includes(search.toLowerCase())
  );

  const scoreColor = (score: number) =>
    score >= 80 ? 'text-[var(--success)] bg-[var(--success-light)]' :
    score >= 60 ? 'text-[var(--warning)] bg-[var(--warning-light)]' :
    'text-[var(--danger)] bg-[var(--danger-light)]';

  const scoreLabel = (score: number) =>
    score >= 80 ? 'Excellent' : score >= 60 ? 'Good' : score >= 40 ? 'Average' : 'Poor';

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}>Builders</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            <span className="font-mono font-semibold text-[var(--text-primary)]">{builders.length}</span> builder profile{builders.length !== 1 ? 's' : ''}
          </p>
        </div>
        <Link href="/admin/builders/new"
          className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-4 text-sm font-semibold leading-none text-white transition-colors duration-150 hover:bg-[#AD2E00] sm:w-auto">
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Add builder</span>
        </Link>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search builders..."
          aria-label="Search builders"
          className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:border-[var(--primary-strong)] focus-visible:outline-none"
        />
      </div>

      {/* Builder cards */}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map(i => <div key={i} className="shimmer h-48 rounded-[var(--radius)]" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="space-y-3 py-20 text-center">
          <HardHat className="mx-auto h-10 w-10 text-[var(--text-muted)]" aria-hidden="true" />
          <h3 className="font-bold text-[var(--text-primary)]">No builders yet</h3>
          <Link href="/admin/builders/new"
            className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00]">
            <Plus className="h-4 w-4" aria-hidden="true" /> Add your first builder
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(builder => (
            <div key={builder.id}
              className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] transition-colors duration-150 hover:border-[var(--border-strong)]">
              {/* Header */}
              <div className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] font-bold text-[var(--text-muted)]">
                      {builder.logo_url
                        ? <img src={builder.logo_url} alt={builder.name} className="h-full w-full rounded-[var(--radius-xs)] bg-[var(--surface)] object-contain p-1" />
                        : <HardHat className="h-5 w-5" aria-hidden="true" />
                      }
                    </div>
                    <div className="min-w-0">
                      <h3 className="line-clamp-2 font-bold leading-tight text-[var(--text-primary)]" title={builder.name}>{builder.name}</h3>
                      <p className="font-mono text-xs text-[var(--text-muted)]">Est. {builder.established_year || 'N/A'}</p>
                    </div>
                  </div>
                  <span className={`flex-shrink-0 rounded-[var(--radius-xs)] px-2 py-0.5 font-mono text-xs font-bold ${scoreColor(builder.builder_score || 0)}`}>
                    {builder.builder_score || 0}
                  </span>
                </div>

                {/* Score label */}
                <div className="flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-[var(--radius-xs)] bg-[var(--surface-raised)]">
                    <div className={`h-full rounded-[var(--radius-xs)] ${
                      (builder.builder_score || 0) >= 80 ? 'bg-[var(--success)]' :
                      (builder.builder_score || 0) >= 60 ? 'bg-[var(--warning)]' : 'bg-[var(--danger)]'
                    }`} style={{ width: `${builder.builder_score || 0}%` }} />
                  </div>
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    {scoreLabel(builder.builder_score || 0)}
                  </span>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-2 gap-2 text-xs text-[var(--text-secondary)]">
                  <div>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">{builder.total_projects_delivered || 0}</span> delivered
                  </div>
                  <div>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">{builder.on_time_delivery_percent || 0}%</span> on-time
                  </div>
                  <div>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">{builder.avg_delay_months || 0}mo</span> avg delay
                  </div>
                  <div>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">{builder.legal_cases || 0}</span> legal cases
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--surface-raised)]/30 px-5 py-3">
                <Link href={`/admin/builders/${builder.id}`}
                  className="text-xs font-semibold text-[var(--primary-strong)] hover:underline">
                  View details
                </Link>
                <div className="flex items-center gap-1">
                  <Link href={`/admin/builders/${builder.id}/edit`}
                    aria-label={`Edit ${builder.name}`}
                    className="rounded-[var(--radius-xs)] p-1.5 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]">
                    <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    aria-label={`Delete ${builder.name}`}
                    onClick={() => handleDelete(builder.id, builder.name)}
                    className="rounded-[var(--radius-xs)] p-1.5 text-[var(--danger)] transition-colors duration-150 hover:bg-[var(--danger-light)]">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
