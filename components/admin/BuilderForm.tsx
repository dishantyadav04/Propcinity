'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Save, Upload, X, Loader2 } from 'lucide-react';
import RichTextEditor from '@/components/admin/RichTextEditor';
import { adminFetch } from '@/lib/admin-fetch';
import { formatBytes, prepareImageForUpload } from '@/lib/image-to-webp';

interface BuilderFormProps {
  initial?: {
    id?: string;
    name?: string | null;
    website?: string | null;
    headquartered?: string | null;
    description?: string | null;
    years_in_business?: number | null;
    total_projects_delivered?: number | null;
    logo_url?: string | null;
  };
  mode: 'new' | 'edit';
}

export default function BuilderForm({ initial, mode }: BuilderFormProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [form, setForm] = useState({
    name: initial?.name || '',
    website: initial?.website || '',
    headquartered: initial?.headquartered || 'Pune',
    description: initial?.description || '',
    years_in_business: initial?.years_in_business ?? 0,
    total_projects_delivered: initial?.total_projects_delivered ?? 0,
    logo_url: initial?.logo_url || '',
  });

  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const set = (key: keyof typeof form, value: string | number) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const handleLogoUpload = async (file: File) => {
    if (file.size > 25 * 1024 * 1024) {
      toast.error('Source logo must be under 25MB');
      return;
    }
    setIsUploadingLogo(true);
    try {
      const prepared = await prepareImageForUpload(file, { maxDimension: 1200 });
      if (prepared.file.size > 5 * 1024 * 1024) {
        toast.error('Converted logo must be under 5MB');
        return;
      }
      const formData = new FormData();
      formData.append('file', prepared.file);
      const res = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw new Error('Upload failed');
      const data = await res.json();
      set('logo_url', data.url);
      toast.success(
        prepared.wasConverted
          ? `Logo uploaded as WebP (${formatBytes(prepared.originalSize)} -> ${formatBytes(prepared.convertedSize)})`
          : 'Logo uploaded'
      );
    } catch {
      toast.error('Logo upload failed');
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      toast.error('Builder name is required');
      return;
    }
    setIsLoading(true);
    const method = mode === 'new' ? 'POST' : 'PUT';
    const url = mode === 'new'
      ? '/api/admin/builders'
      : `/api/admin/builders?id=${initial?.id}`;

    const res = await adminFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.name.trim(),
        website: form.website.trim() || null,
        headquartered: form.headquartered.trim() || null,
        description: form.description || null,
        years_in_business: Number(form.years_in_business) || 0,
        total_projects_delivered: Number(form.total_projects_delivered) || 0,
        logo_url: form.logo_url.trim() || null,
      }),
    });

    if (res.ok) {
      toast.success(mode === 'new' ? 'Builder created' : 'Builder updated');
      router.push('/admin/builders');
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || 'Failed');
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

      <div className="space-y-5">
        <div className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-xs font-semibold text-[var(--text-secondary)]">Identity</h2>
          <div className="space-y-3">
            <div>
              <label htmlFor="builder-name" className="text-xs font-semibold text-[var(--text-secondary)]">Builder name *</label>
              <input id="builder-name" value={form.name} onChange={e => set('name', e.target.value)}
                placeholder="e.g. Godrej Properties"
                className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="builder-website" className="text-xs font-semibold text-[var(--text-secondary)]">Website</label>
                <input id="builder-website" value={form.website} onChange={e => set('website', e.target.value)}
                  placeholder="https://..."
                  className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none" />
              </div>
              <div>
                <label htmlFor="builder-hq" className="text-xs font-semibold text-[var(--text-secondary)]">Headquartered</label>
                <input id="builder-hq" value={form.headquartered} onChange={e => set('headquartered', e.target.value)}
                  placeholder="Pune"
                  className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none" />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="builder-years" className="text-xs font-semibold text-[var(--text-secondary)]">Years in business</label>
                <input
                  id="builder-years"
                  type="number"
                  min={0}
                  max={200}
                  value={form.years_in_business}
                  onChange={e => set('years_in_business', Number(e.target.value))}
                  className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                />
              </div>
              <div>
                <label htmlFor="builder-delivered" className="text-xs font-semibold text-[var(--text-secondary)]">Projects delivered</label>
                <input
                  id="builder-delivered"
                  type="number"
                  min={0}
                  max={500}
                  value={form.total_projects_delivered}
                  onChange={e => set('total_projects_delivered', Number(e.target.value))}
                  className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                />
              </div>
            </div>

            <div>
              <span className="mb-2 block text-xs font-semibold text-[var(--text-secondary)]">
                Description
              </span>
              <RichTextEditor
                content={form.description}
                onChange={(html) => set('description', html)}
                placeholder="Write a description for this builder: background, regions, and project types..."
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
      </div>
    </div>
  );
}
