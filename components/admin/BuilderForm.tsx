'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Save, Upload, X, Loader2 } from 'lucide-react';
import RichTextEditor from '@/components/admin/RichTextEditor';
import { adminFetch } from '@/lib/admin-fetch';

interface BuilderFormProps {
  initial?: any;
  mode: 'new' | 'edit';
}

export default function BuilderForm({ initial, mode }: BuilderFormProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [form, setForm] = useState({
    name: initial?.name || '',
    website: initial?.website || '',
    established_year: initial?.established_year || '',
    headquartered: initial?.headquartered || 'Pune',
    description: initial?.description || '',
    years_in_business: initial?.years_in_business ||
      (initial?.established_year
        ? Math.max(0, new Date().getFullYear() - parseInt(initial.established_year))
        : 0),
    total_projects_delivered: initial?.total_projects_delivered || 0,
    on_time_delivery_percent: initial?.on_time_delivery_percent ?? 100,
    avg_delay_months: initial?.avg_delay_months || 0,
    legal_cases: initial?.legal_cases || 0,
    customer_complaints: initial?.customer_complaints || 0,
    refund_disputes: initial?.refund_disputes || 0,
    logo_url: initial?.logo_url || '',
  });

  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const calculateBuilderScore = (data: typeof form) => Math.min(100, Math.round(
    (data.on_time_delivery_percent * 0.4) +
    ((1 - Math.min(data.legal_cases / 10, 1)) * 100 * 0.3) +
    ((1 - Math.min(data.customer_complaints / 50, 1)) * 100 * 0.2) +
    ((1 - Math.min(data.avg_delay_months / 24, 1)) * 100 * 0.1)
  ))

  const builderScore = calculateBuilderScore(form)
  const scoreColor = builderScore >= 75 ? '#22c55e' : builderScore >= 50 ? '#f59e0b' : '#ef4444'

  // Auto-compute years_in_business whenever established_year changes
  const computedYearsInBusiness = form.established_year
    ? Math.max(0, new Date().getFullYear() - Number(form.established_year))
    : form.years_in_business;

  const set = (key: string, value: any) => setForm(prev => ({ ...prev, [key]: value }));

  const handleLogoUpload = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Logo must be under 5MB');
      return;
    }
    setIsUploadingLogo(true);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw new Error('Upload failed');
      const data = await res.json();
      set('logo_url', data.url);
      toast.success('Logo uploaded');
    } catch {
      toast.error('Logo upload failed');
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleSubmit = async () => {
    if (!form.name) { toast.error('Builder name is required'); return; }
    setIsLoading(true);
    const method = mode === 'new' ? 'POST' : 'PUT';
    const url = mode === 'new'
      ? '/api/admin/builders'
      : `/api/admin/builders?id=${initial.id}`;

    const res = await adminFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        builder_score: builderScore,
        years_in_business: computedYearsInBusiness,
        established_year: form.established_year ? String(form.established_year) : null,
        total_projects_delivered: Number(form.total_projects_delivered),
        on_time_delivery_percent: Number(form.on_time_delivery_percent),
        avg_delay_months: Number(form.avg_delay_months),
        legal_cases: Number(form.legal_cases),
        customer_complaints: Number(form.customer_complaints),
        refund_disputes: Number(form.refund_disputes),
      }),
    });

    if (res.ok) {
      toast.success(mode === 'new' ? 'Builder created' : 'Builder updated');
      router.push('/admin/builders');
    } else {
      const err = await res.json();
      toast.error(err.error || 'Failed');
      if (err.details) {
        try {
          const flattened = typeof err.details === 'string' ? err.details : JSON.stringify(err.details)
          toast.error(flattened)
        } catch (e) {
          // ignore
        }
      }
    }
    setIsLoading(false);
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}>
          {mode === 'new' ? 'Add builder' : `Edit: ${initial?.name}`}
        </h1>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={isLoading}
          className="flex items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-50">
          <Save className="h-4 w-4" aria-hidden="true" />
          {isLoading ? 'Saving...' : 'Save builder'}
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main form */}
        <div className="space-y-5 lg:col-span-3">
          {/* Identity */}
          <div className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-xs font-semibold text-[var(--text-secondary)]">Identity</h2>
            <div className="space-y-3">
              <div>
                <label htmlFor="builder-name" className="text-xs font-semibold text-[var(--text-secondary)]">Builder name *</label>
                <input id="builder-name" value={form.name} onChange={e => set('name', e.target.value)}
                  placeholder="e.g. Godrej Properties"
                  className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="builder-website" className="text-xs font-semibold text-[var(--text-secondary)]">Website</label>
                  <input id="builder-website" value={form.website} onChange={e => set('website', e.target.value)}
                    placeholder="https://..."
                    className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none" />
                </div>
                <div>
                  <label htmlFor="builder-est-year" className="text-xs font-semibold text-[var(--text-secondary)]">Established year</label>
                  <input id="builder-est-year" type="number" value={form.established_year}
                    onChange={e => {
                      const yr = e.target.value;
                      set('established_year', yr);
                      if (yr) {
                        const currentYear = new Date().getFullYear();
                        const yib = Math.max(0, currentYear - parseInt(yr));
                        set('years_in_business', yib);
                      }
                    }}
                    placeholder="2000"
                    className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none" />
                  {form.established_year && (
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {Math.max(0, new Date().getFullYear() - parseInt(form.established_year || '0'))} years in business (auto-calculated)
                    </p>
                  )}
                </div>
              </div>
              <div>
                <span className="mb-2 block text-xs font-semibold text-[var(--text-secondary)]">
                  Description
                </span>
                <RichTextEditor
                  content={form.description}
                  onChange={(html) => set('description', html)}
                  placeholder="Write a rich description for this builder: background, track record, specialties..."
                  minHeight="200px"
                />
              </div>

              {/* Logo */}
              <div>
                <label htmlFor="builder-logo-url" className="text-xs font-semibold text-[var(--text-secondary)]">Builder logo</label>
                <div className="mt-1">
                  {form.logo_url ? (
                    <div className="group relative h-24 w-24 overflow-hidden rounded-[var(--radius-xs)] border border-[var(--border)]">
                      <img src={form.logo_url} alt="Builder logo" className="h-full w-full bg-[var(--surface)] object-contain p-1" />
                      <button
                        type="button"
                        aria-label="Remove builder logo"
                        onClick={() => set('logo_url', '')}
                        className="absolute right-1 top-1 rounded-full bg-black/50 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        onDragOver={e => e.preventDefault()}
                        onDrop={e => {
                          e.preventDefault();
                          const file = e.dataTransfer.files[0];
                          if (file) handleLogoUpload(file);
                        }}
                        className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-[var(--radius-xs)] border-2 border-dashed border-[var(--border)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:bg-[var(--primary-light)]/40"
                      >
                        {isUploadingLogo ? (
                          <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none text-[var(--primary-strong)]" />
                        ) : (
                          <>
                            <Upload className="h-5 w-5 text-[var(--text-muted)]" />
                            <span className="text-center text-xs font-semibold leading-tight text-[var(--text-secondary)]">
                              Upload<br />logo
                            </span>
                          </>
                        )}
                      </button>
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={e => {
                          const file = e.target.files?.[0];
                          if (file) handleLogoUpload(file);
                        }}
                      />
                    </>
                  )}
                  {/* Also allow pasting a URL directly */}
                  <input
                    id="builder-logo-url"
                    value={form.logo_url}
                    onChange={e => set('logo_url', e.target.value)}
                    placeholder="https://... or drag-and-drop above"
                    className="mt-2 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Builder Details (formerly score inputs) */}
          <div className="space-y-5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[var(--text-secondary)]">
                Builder track record &amp; legal
              </h2>
              <div className="flex items-center gap-2">
                <div className="relative flex h-14 w-14 items-center justify-center">
                  <svg className="absolute" width="56" height="56" viewBox="0 0 56 56">
                    <circle cx="28" cy="28" r="20" fill="none" stroke="var(--border)" strokeWidth="4" />
                    <circle
                      cx="28" cy="28" r="20" fill="none"
                      stroke={scoreColor} strokeWidth="4"
                      strokeDasharray={2 * Math.PI * 20}
                      strokeDashoffset={(2 * Math.PI * 20) - (builderScore / 100) * (2 * Math.PI * 20)}
                      strokeLinecap="round" transform="rotate(-90 28 28)"
                    />
                  </svg>
                  <span className="font-mono text-xs font-bold" style={{ color: scoreColor }}>{builderScore}</span>
                </div>
                <span className="text-xs font-semibold text-[var(--text-muted)]">Score</span>
              </div>
            </div>

            {/* Track Record */}
            {[
              { key: 'total_projects_delivered', label: 'Projects delivered', min: 0, max: 200, suffix: '' },
              { key: 'on_time_delivery_percent', label: 'On-time delivery %', min: 0, max: 100, suffix: '%' },
              { key: 'avg_delay_months', label: 'Avg delay (months)', min: 0, max: 36, suffix: 'mo' },
              { key: 'legal_cases', label: 'Legal cases', min: 0, max: 10, suffix: '' },
              { key: 'customer_complaints', label: 'Customer complaints', min: 0, max: 20, suffix: '' },
              { key: 'refund_disputes', label: 'Refund disputes', min: 0, max: 10, suffix: '' },
            ].map(field => (
              <div key={field.key}>
                <label htmlFor={`builder-field-${field.key}`} className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {field.label}{field.suffix ? ` (${field.suffix})` : ''}
                </label>
                <input
                  id={`builder-field-${field.key}`}
                  type="number"
                  min={field.min}
                  max={field.max}
                  value={(form as any)[field.key]}
                  onChange={e => set(field.key, Number(e.target.value))}
                  className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
