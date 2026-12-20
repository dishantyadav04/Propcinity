'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft, Edit2, Plus, CheckCircle2, Clock,
  AlertTriangle, Building2
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import sanitizeHtml from 'sanitize-html';
import { SANITIZE_CONFIG } from '@/lib/sanitize';
import { adminFetch } from '@/lib/admin-fetch';
import { useBreadcrumbLabel } from '@/components/admin/BreadcrumbLabel';

export default function BuilderDetailPage() {
  const params = useParams();
  const id = params?.id as string;
  const router = useRouter();
  const [builder, setBuilder] = useState<any>(null);
  const [projects, setProjects] = useState<any[]>([]);
  useBreadcrumbLabel(builder?.name as string | undefined);
  const [showUpdateForm, setShowUpdateForm] = useState(false);
  const [selectedProject, setSelectedProject] = useState('');
  const [updateForm, setUpdateForm] = useState({
    delay_months: 0, is_delivered: false, complaints_count: 0,
    quality_rating: 3, notes: '', actual_possession: ''
  });

  useEffect(() => {
    adminFetch('/api/admin/builders')
      .then(r => r.json())
      .then(d => setBuilder((d.builders || []).find((b: any) => b.id === id) || null));

    adminFetch('/api/admin/projects')
      .then(r => r.json())
      .then(d => {
        const linked = (d.projects || []).filter((p: any) => p.builder_id === id);
        setProjects(linked);
      });
  }, [id]);

  const handleProjectUpdate = async () => {
    const project = projects.find((p: any) => p.id === selectedProject);
    const res = await adminFetch(`/api/admin/builders/${id}/project-update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: selectedProject,
        project_name: project?.name,
        ...updateForm,
      }),
    });
    if (res.ok) {
      toast.success('Project update saved. Builder score recalculated.');
      setShowUpdateForm(false);
      adminFetch('/api/admin/builders')
        .then(r => r.json())
        .then(d => setBuilder((d.builders || []).find((b: any) => b.id === id) || null));
    } else {
      toast.error('Failed to save update');
    }
  };

  if (!builder) {
    return (
      <div className="max-w-5xl space-y-4">
        <div className="shimmer h-10 w-64 rounded-[var(--radius-xs)]" />
        <div className="shimmer h-44 rounded-[var(--radius)]" />
      </div>
    );
  }

  const scoreColor = builder.builder_score >= 80 ? 'text-[var(--success)]' :
    builder.builder_score >= 60 ? 'text-[var(--warning)]' : 'text-[var(--danger)]';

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
          <p className="text-sm text-[var(--text-muted)]">{builder.headquartered} · Est. {builder.established_year}</p>
        </div>
        <Link href={`/admin/builders/${id}/edit`}
          className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-raised)]">
          <Edit2 className="h-4 w-4" aria-hidden="true" /> Edit
        </Link>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Score card */}
        <div className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 text-center">
          <p className="text-xs font-semibold text-[var(--text-secondary)]">Builder score</p>
          <p className={`font-mono text-5xl font-bold ${scoreColor}`}>{builder.builder_score}</p>
          <div className="h-2 overflow-hidden rounded-[var(--radius-xs)] bg-[var(--surface-raised)]">
            <div className={`h-full rounded-[var(--radius-xs)] ${
              builder.builder_score >= 80 ? 'bg-[var(--success)]' :
              builder.builder_score >= 60 ? 'bg-[var(--warning)]' : 'bg-[var(--danger)]'
            }`} style={{ width: `${builder.builder_score}%` }} />
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Affects trust score of <span className="font-mono font-semibold text-[var(--text-primary)]">{projects.length}</span> linked project{projects.length !== 1 ? 's' : ''}
          </p>
        </div>

        {/* Stats */}
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-2">
          <h2 className="mb-4 text-xs font-semibold text-[var(--text-secondary)]">Key metrics</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { label: 'Projects delivered', value: builder.total_projects_delivered || 0 },
              { label: 'On-time %', value: `${builder.on_time_delivery_percent || 0}%` },
              { label: 'Avg delay', value: `${builder.avg_delay_months || 0}mo` },
              { label: 'Legal cases', value: builder.legal_cases || 0 },
              { label: 'Complaints', value: builder.customer_complaints || 0 },
              { label: 'Years in business', value: builder.years_in_business || 'N/A' },
            ].map(m => (
              <div key={m.label} className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)]/50 p-3">
                <p className="text-xs font-medium text-[var(--text-muted)]">{m.label}</p>
                <p className="mt-0.5 font-mono text-lg font-bold text-[var(--text-primary)]">{m.value}</p>
              </div>
            ))}
          </div>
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
          <button
            type="button"
            onClick={() => setShowUpdateForm(!showUpdateForm)}
            className="flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00]">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add project update
          </button>
        </div>

        {/* Project update form */}
        {showUpdateForm && (
          <div className="space-y-4 border-b border-[var(--border)] bg-[var(--primary-light)]/60 p-5">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Update delivery data (affects builder score)
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="builder-update-project" className="text-xs font-semibold text-[var(--text-secondary)]">Project</label>
                <select id="builder-update-project" value={selectedProject} onChange={e => setSelectedProject(e.target.value)}
                  className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none">
                  <option value="">Select project...</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="builder-update-delay" className="text-xs font-semibold text-[var(--text-secondary)]">Delay (months)</label>
                <input id="builder-update-delay" type="number" min={0} value={updateForm.delay_months}
                  onChange={e => setUpdateForm(f => ({ ...f, delay_months: Number(e.target.value) }))}
                  className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none" />
              </div>
              <div>
                <label htmlFor="builder-update-complaints" className="text-xs font-semibold text-[var(--text-secondary)]">Complaints</label>
                <input id="builder-update-complaints" type="number" min={0} value={updateForm.complaints_count}
                  onChange={e => setUpdateForm(f => ({ ...f, complaints_count: Number(e.target.value) }))}
                  className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none" />
              </div>
              <div>
                <label htmlFor="builder-update-quality" className="text-xs font-semibold text-[var(--text-secondary)]">Quality rating (1-5)</label>
                <input id="builder-update-quality" type="number" min={1} max={5} value={updateForm.quality_rating}
                  onChange={e => setUpdateForm(f => ({ ...f, quality_rating: Number(e.target.value) }))}
                  className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none" />
              </div>
              <div className="col-span-2">
                <label htmlFor="builder-update-notes" className="text-xs font-semibold text-[var(--text-secondary)]">Notes</label>
                <textarea id="builder-update-notes" value={updateForm.notes} rows={2}
                  onChange={e => setUpdateForm(f => ({ ...f, notes: e.target.value }))}
                  className="mt-1 w-full resize-none rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none" />
              </div>
              <label className="col-span-2 flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={updateForm.is_delivered}
                  onChange={e => setUpdateForm(f => ({ ...f, is_delivered: e.target.checked }))}
                  className="h-4 w-4 accent-[var(--primary-strong)]" />
                Mark as delivered
              </label>
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={handleProjectUpdate}
                className="rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00]">
                Save and recalculate score
              </button>
              <button type="button" onClick={() => setShowUpdateForm(false)}
                className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-raised)]">
                Cancel
              </button>
            </div>
          </div>
        )}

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
              <span className={`rounded-[var(--radius-xs)] px-2 py-0.5 font-mono text-xs font-bold ${
                (p.trust_score || 0) >= 70 ? 'bg-[var(--success-light)] text-[var(--success)]' :
                (p.trust_score || 0) >= 45 ? 'bg-[var(--warning-light)] text-[var(--warning)]' :
                'bg-[var(--danger-light)] text-[var(--danger)]'
              }`}>
                Trust: {p.trust_score || 0}
              </span>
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
