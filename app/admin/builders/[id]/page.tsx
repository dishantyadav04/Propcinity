'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Edit2, Building2 } from 'lucide-react';
import Link from 'next/link';
import sanitizeHtml from 'sanitize-html';
import { SANITIZE_CONFIG } from '@/lib/sanitize';
import { adminFetch } from '@/lib/admin-fetch';
import { useBreadcrumbLabel } from '@/components/admin/BreadcrumbLabel';

interface BuilderDetail {
  id: string;
  name: string;
  headquartered?: string | null;
  website?: string | null;
  logo_url?: string | null;
  description?: string | null;
  years_in_business?: number | null;
  total_projects_delivered?: number | null;
}

interface LinkedProject {
  id: string;
  name: string;
  location?: string | null;
  is_published?: boolean;
  builder_id?: string | null;
}

export default function BuilderDetailPage() {
  const params = useParams();
  const id = params?.id as string;
  const router = useRouter();
  const [builder, setBuilder] = useState<BuilderDetail | null>(null);
  const [projects, setProjects] = useState<LinkedProject[]>([]);
  useBreadcrumbLabel(builder?.name);

  useEffect(() => {
    adminFetch('/api/admin/builders')
      .then(r => r.json())
      .then(d => setBuilder((d.builders || []).find((b: BuilderDetail) => b.id === id) || null));

    adminFetch('/api/admin/projects')
      .then(r => r.json())
      .then(d => {
        const linked = (d.projects || []).filter((p: LinkedProject) => p.builder_id === id);
        setProjects(linked);
      });
  }, [id]);

  if (!builder) {
    return (
      <div className="max-w-5xl space-y-4">
        <div className="shimmer h-10 w-64 rounded-[var(--radius-xs)]" />
        <div className="shimmer h-44 rounded-[var(--radius)]" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4 border-b border-[var(--border)] pb-4">
        <button
          type="button"
          aria-label="Back to builders"
          onClick={() => router.push('/admin/builders')}
          className="rounded-[var(--radius-xs)] p-2 text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-raised)]">
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}>{builder.name}</h1>
          {builder.headquartered && (
            <p className="text-sm text-[var(--text-muted)]">{builder.headquartered}</p>
          )}
        </div>
        <Link href={`/admin/builders/${id}/edit`}
          className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-raised)]">
          <Edit2 className="h-4 w-4" aria-hidden="true" /> Edit
        </Link>
      </div>

      {/* Key metrics */}
      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="mb-4 text-xs font-semibold text-[var(--text-secondary)]">Overview</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            { label: 'Years in business', value: builder.years_in_business ?? 'N/A' },
            { label: 'Projects delivered', value: builder.total_projects_delivered ?? 0 },
            { label: 'Linked projects', value: projects.length },
          ].map(m => (
            <div key={m.label} className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)]/50 p-3">
              <p className="text-xs font-medium text-[var(--text-muted)]">{m.label}</p>
              <p className="mt-0.5 font-mono text-lg font-bold text-[var(--text-primary)]">{m.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Description */}
      {builder.description && (
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="mb-3 text-xs font-semibold text-[var(--text-secondary)]">Description</h2>
          <div
            className="prose prose-sm max-w-none text-[var(--text-secondary)]
              [&_h1]:text-xl [&_h1]:font-bold [&_h2]:text-lg [&_h2]:font-bold
              [&_p]:leading-relaxed [&_a]:text-[var(--primary-strong)] [&_a]:underline
              [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(builder.description, SANITIZE_CONFIG) }}
          />
        </div>
      )}

      {/* Linked projects */}
      <div className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-raised)]/40 px-5 py-3.5">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            Linked projects (<span className="font-mono">{projects.length}</span>)
          </h2>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {projects.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-[var(--text-muted)]">
              No projects linked to this builder yet.
            </p>
          ) : projects.map(p => (
            <div key={p.id} className="flex items-center gap-4 px-5 py-3.5">
              <Building2 className="h-4 w-4 flex-shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <div className="flex-1">
                <p className="text-sm font-bold text-[var(--text-primary)]">{p.name}</p>
                <p className="text-xs text-[var(--text-muted)]">{p.location}</p>
              </div>
              <span className={`rounded-[var(--radius-xs)] px-2 py-0.5 text-xs font-semibold ${
                p.is_published ? 'bg-[var(--success-light)] text-[var(--success)]' : 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'
              }`}>
                {p.is_published ? 'Live' : 'Draft'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
