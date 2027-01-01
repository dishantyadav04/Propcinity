'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { BlogInput } from '@/lib/blog-schema';
import { slugify } from '@/lib/utils';
import SeoPreview from '@/components/admin/SeoPreview';
import type { Blog } from '@/types/blog';
import RichTextEditor from '@/components/admin/RichTextEditor';
import {
  Upload,
  Eye, EyeOff, Plus, Trash2, ExternalLink, X, Check, ChevronUp, ChevronDown,
} from 'lucide-react';
import { adminFetch } from '@/lib/admin-fetch';
import { formatBytes, prepareImageForUpload } from '@/lib/image-to-webp';

interface BlogFormProps {
  blogId?: string;
}

function ImageUploadField({ value, onChange, label, id, placeholder = 'https://...', onUpload }: {
  value: string
  onChange: (url: string) => void
  label: string
  id: string
  placeholder?: string
  onUpload: (file: File) => Promise<string | null>
}) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const upload = async (file: File) => {
    if (file.size > 25 * 1024 * 1024) { setError('Max 25MB source image'); return }
    setError(''); setUploading(true)
    const url = await onUpload(file)
    if (url) onChange(url)
    setUploading(false)
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">{label}</label>

      {value ? (
        <div className="relative w-full overflow-hidden rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)]">
          <img src={value} alt="preview" className="mx-auto block h-auto max-h-64 w-full object-contain" />
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Remove image"
            className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) upload(f) }}
            className="flex h-32 w-full cursor-pointer flex-col items-center justify-center rounded-[var(--radius-xs)] border-2 border-dashed border-[var(--border)] bg-[var(--surface)] transition-colors duration-150 hover:border-[var(--primary-strong)]"
          >
            {uploading ? <span className="text-xs text-[var(--text-muted)]">Uploading...</span> : (
              <>
                <Upload className="mb-1 h-5 w-5 text-[var(--text-muted)]" />
                <span className="text-xs text-[var(--text-muted)]">Click or drag to upload</span>
                <span className="mt-0.5 text-[10px] text-[var(--text-muted)]">Auto-converts to WebP</span>
              </>
            )}
          </button>
          <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) upload(f) }} />
        </>
      )}

      {error && <p className="mt-1 text-xs text-[var(--danger)]">{error}</p>}

      <input
        id={id}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-2 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
      />
    </div>
  )
}

function AvatarUploadField({ value, onChange, name, onUpload }: {
  value: string; onChange: (url: string) => void; name: string
  onUpload: (file: File) => Promise<string | null>
}) {
  const [uploading, setUploading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const initials = name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)

  const upload = async (file: File) => {
    setUploading(true)
    const url = await onUpload(file)
    if (url) onChange(url)
    setUploading(false)
  }

  return (
    <div>
      <label htmlFor="blog-author-avatar" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Author avatar</label>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          aria-label="Upload author avatar"
          className="flex h-12 w-12 flex-shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[var(--radius-xs)] border-2 border-dashed border-[var(--border)] bg-[var(--surface-raised)] transition-colors duration-150 hover:border-[var(--primary-strong)]"
        >
          {uploading ? <span className="text-xs text-[var(--text-muted)]">...</span>
            : value ? <img src={value} alt={name} className="h-full w-full object-cover" />
            : <span className="font-mono text-xs font-bold text-[var(--text-muted)]">{initials || '+'}</span>
          }
        </button>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) upload(f) }} />
        <div className="flex-1">
          <input
            id="blog-author-avatar"
            value={value}
            onChange={e => onChange(e.target.value)}
            placeholder="https://... or upload"
            className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
          />
          {value && <button type="button" onClick={() => onChange('')} className="mt-1 text-xs font-semibold text-[var(--danger)]">Remove</button>}
        </div>
      </div>
    </div>
  )
}

export default function BlogForm({ blogId }: BlogFormProps) {
  const router = useRouter();
  const isEditing = !!blogId;

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [coverImageAlt, setCoverImageAlt] = useState('');
  const [category, setCategory] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [authorName, setAuthorName] = useState('Propcinity Team');
  const [authorAvatar, setAuthorAvatar] = useState('');
  const [status, setStatus] = useState<'draft' | 'published' | 'scheduled'>('draft');
  const [scheduledAt, setScheduledAt] = useState('');
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [canonicalUrl, setCanonicalUrl] = useState('');
  const [ogImage, setOgImage] = useState('');
  const [keywords, setKeywords] = useState<string[]>([]);
  const [keywordInput, setKeywordInput] = useState('');
  const [faqItems, setFaqItems] = useState<{ question: string; answer: string }[]>([]);
  const [showSeoPanel, setShowSeoPanel] = useState(false);
  const [showFaqPanel, setShowFaqPanel] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [contentHtml, setContentHtml] = useState('');
  const [isLoading, setIsLoading] = useState(isEditing);
  const [slugCheckState, setSlugCheckState] = useState<{ slug: string; available: boolean | null }>({
    slug: '',
    available: null,
  });

  // Load existing blog data
  useEffect(() => {
    if (!blogId) return;
    adminFetch(`/api/admin/blogs/${blogId}`)
      .then(r => r.json())
      .then(({ blog }: { blog: Blog }) => {
        if (!blog) return;
        setTitle(blog.title);
        setSlug(blog.slug);
        setExcerpt(blog.excerpt || '');
        setCoverImage(blog.coverImage || '');
        setCoverImageAlt(blog.coverImageAlt || '');
        setCategory(blog.category || '');
        setTags(blog.tags || []);
        setAuthorName(blog.authorName);
        setAuthorAvatar(blog.authorAvatar || '');
        setStatus(blog.status);
        setScheduledAt(blog.scheduledAt || '');
        setMetaTitle(blog.metaTitle || '');
        setMetaDescription(blog.metaDescription || '');
        setCanonicalUrl(blog.canonicalUrl || '');
        setOgImage(blog.ogImage || '');
        setKeywords(blog.keywords || []);
        setFaqItems(blog.faqJsonld || []);
        setContentHtml(blog.contentHtml || '');
      })
      .catch(console.error)
      .finally(() => setIsLoading(false));
  }, [blogId]);

  useEffect(() => {
    if (!slug || isEditing) return;
    let cancelled = false;
    adminFetch(`/api/admin/blogs?slug=${encodeURIComponent(slug)}`)
      .then(res => res.json())
      .then(json => {
        if (!cancelled) setSlugCheckState({ slug, available: json.available });
      })
      .catch(() => {
        if (!cancelled) setSlugCheckState({ slug, available: null });
      });
    return () => { cancelled = true; };
  }, [slug, isEditing]);

  const slugChecking = !isEditing && !!slug && slugCheckState.slug !== slug;
  const slugAvailable = !isEditing && !!slug && slugCheckState.slug === slug ? slugCheckState.available : null;

  // Image upload handler (auto-converts to WebP in browser)
  const handleImageUpload = async (file: File): Promise<string | null> => {
    try {
      const prepared = await prepareImageForUpload(file);
      const formData = new FormData();
      formData.append('file', prepared.file);
      const res = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw new Error('Upload failed');
      const json = await res.json();
      if (prepared.wasConverted) {
        toast.success(`Uploaded as WebP (${formatBytes(prepared.originalSize)} -> ${formatBytes(prepared.convertedSize)})`);
      }
      return json.url || null;
    } catch {
      toast.error('Image upload failed');
      return null;
    }
  };

  const addTag = () => {
    const t = tagInput.trim();
    if (t && !tags.includes(t)) {
      setTags([...tags, t]);
      setTagInput('');
    }
  };

  const removeTag = (t: string) => setTags(tags.filter(x => x !== t));

  const addKeyword = () => {
    const k = keywordInput.trim();
    if (k && !keywords.includes(k)) {
      setKeywords([...keywords, k]);
      setKeywordInput('');
    }
  };

  const removeKeyword = (k: string) => setKeywords(keywords.filter(x => x !== k));

  const addFaqItem = () => {
    setFaqItems([...faqItems, { question: '', answer: '' }]);
  };

  const updateFaqItem = (index: number, field: 'question' | 'answer', value: string) => {
    const updated = [...faqItems];
    updated[index] = { ...updated[index], [field]: value };
    setFaqItems(updated);
  };

  const removeFaqItem = (index: number) => {
    setFaqItems(faqItems.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    const html = contentHtml;

    const payload: BlogInput = {
      title,
      slug,
      excerpt: excerpt || undefined,
      contentHtml: html,
      coverImage: coverImage || undefined,
      coverImageAlt: coverImageAlt || undefined,
      authorName,
      authorAvatar: authorAvatar || undefined,
      category: category || undefined,
      tags,
      status,
      publishedAt: undefined,
      scheduledAt: scheduledAt || undefined,
      metaTitle: metaTitle || undefined,
      metaDescription: metaDescription || undefined,
      canonicalUrl: canonicalUrl || undefined,
      ogImage: ogImage || undefined,
      faqJsonld: faqItems.length > 0 ? faqItems : undefined,
      keywords,
    };

    setIsSubmitting(true);
    try {
      const method = isEditing ? 'PUT' : 'POST';
      const url = isEditing ? `/api/admin/blogs/${blogId}` : '/api/admin/blogs';
      const res = await adminFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed');
      }
      toast.success(isEditing ? 'Blog updated' : 'Blog created');
      router.push('/blogs');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="shimmer h-96 rounded-[var(--radius)] border border-[var(--border)]" />
    );
  }

  const seoScore: { label: string; check: boolean; value?: string }[] = [
    { label: 'Title (50-60 chars)', check: title.length >= 20 && title.length <= 70, value: `${title.length} chars` },
    { label: 'Meta description (120-155)', check: metaDescription.length >= 70 && metaDescription.length <= 160, value: `${metaDescription.length} chars` },
    { label: 'Slug (under 70 chars)', check: slug.length > 0 && slug.length <= 70, value: `${slug.length} chars` },
    { label: 'Cover image with alt', check: !!coverImage && !!coverImageAlt },
    { label: 'H1 present', check: contentHtml.includes('<h1') },
    { label: 'Reading time', check: true, value: `${Math.ceil(contentHtml.replace(/<[^>]*>/g, '').split(/\s+/).filter(Boolean).length / 200)} min` },
  ];

  return (
    <div className="space-y-6">
      {/* Title */}
      <div>
        <label htmlFor="blog-title" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
          Title <span className="text-[var(--danger)]">*</span>
        </label>
        <input
          id="blog-title"
          value={title}
          onChange={e => {
            const nextTitle = e.target.value;
            setTitle(nextTitle);
            if (!isEditing && nextTitle && !slug) {
              setSlug(slugify(nextTitle));
            }
          }}
          placeholder="Enter blog title..."
          className="w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-bold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
          style={{ fontFamily: 'var(--font-display)' }}
        />
      </div>

      {/* Slug */}
      <div>
        <label htmlFor="blog-slug" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
          Slug
        </label>
        <div className="flex items-center gap-2">
          <input
            id="blog-slug"
            value={slug}
            onChange={e => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
            placeholder="blog-post-slug"
            className="flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
          />
          {slugChecking && <span className="text-xs text-[var(--text-muted)]">Checking...</span>}
          {slugAvailable === false && <span className="text-xs font-bold text-[var(--danger)]">Unavailable</span>}
          {slugAvailable === true && <span className="text-xs font-bold text-[var(--success)]">Available</span>}
        </div>
      </div>

      {/* Excerpt */}
      <div>
        <label htmlFor="blog-excerpt" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
          Excerpt
          <span className="ml-2 font-mono text-xs font-normal text-[var(--text-muted)]">
            ({excerpt.length}/300)
          </span>
        </label>
        <textarea
          id="blog-excerpt"
          value={excerpt}
          onChange={e => setExcerpt(e.target.value.slice(0, 300))}
          rows={2}
          placeholder="Brief summary of the post..."
          className="w-full resize-none rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
        />
      </div>

      {/* Cover image */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <ImageUploadField
            id="blog-cover-image"
            value={coverImage}
            onChange={setCoverImage}
            label="Cover image (1200x630 recommended)"
            onUpload={handleImageUpload}
          />
        </div>
        <div>
          <label htmlFor="blog-cover-alt" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
            Cover alt text
          </label>
          <input
            id="blog-cover-alt"
            value={coverImageAlt}
            onChange={e => setCoverImageAlt(e.target.value)}
            placeholder="Describe the cover image"
            className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
          />
        </div>
      </div>

      {/* Category & author */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="blog-category" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Category</label>
          <input
            id="blog-category"
            value={category}
            onChange={e => setCategory(e.target.value)}
            placeholder="e.g. Home Buying"
            className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
          />
        </div>
        <div>
          <label htmlFor="blog-author-name" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Author name</label>
          <input
            id="blog-author-name"
            value={authorName}
            onChange={e => setAuthorName(e.target.value)}
            className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
          />
        </div>
        <div>
          <AvatarUploadField
            value={authorAvatar}
            onChange={setAuthorAvatar}
            name={authorName}
            onUpload={handleImageUpload}
          />
        </div>
      </div>

      {/* Tags */}
      <div>
        <label htmlFor="blog-tag-input" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Tags</label>
        <div className="mb-2 flex items-center gap-2">
          <input
            id="blog-tag-input"
            value={tagInput}
            onChange={e => setTagInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }}
            placeholder="Add a tag and press Enter"
            className="flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
          />
          <button type="button" onClick={addTag} className="rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00]">Add</button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tags.map(t => (
            <span key={t} className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--primary-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary-strong)]">
              {t}
              <button type="button" aria-label={`Remove tag ${t}`} onClick={() => removeTag(t)} className="hover:text-[var(--danger)]">&times;</button>
            </span>
          ))}
        </div>
      </div>

      {/* Status */}
      <div className="flex items-center gap-4">
        <label htmlFor="blog-status" className="text-xs font-semibold text-[var(--text-secondary)]">Status</label>
        <select
          id="blog-status"
          value={status}
          onChange={e => setStatus(e.target.value as 'draft' | 'published' | 'scheduled')}
          className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
        >
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="scheduled">Scheduled</option>
        </select>
        {status === 'scheduled' && (
          <input
            type="datetime-local"
            aria-label="Scheduled publish time"
            value={scheduledAt ? scheduledAt.slice(0, 16) : ''}
            onChange={e => setScheduledAt(e.target.value ? new Date(e.target.value).toISOString() : '')}
            className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          />
        )}
      </div>

      {/* Rich text editor */}
      <RichTextEditor
        content={contentHtml}
        onChange={setContentHtml}
        placeholder="Write your blog post..."
        minHeight="400px"
      />

      {/* SEO Panel */}
      <div className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        <button
          type="button"
          onClick={() => setShowSeoPanel(!showSeoPanel)}
          className="flex w-full items-center justify-between bg-[var(--surface-raised)]/60 px-4 py-3 transition-colors duration-150 hover:bg-[var(--surface-raised)]"
        >
          <span className="text-sm font-bold text-[var(--text-primary)]">
            {showSeoPanel ? <Eye className="mr-2 inline h-4 w-4" /> : <EyeOff className="mr-2 inline h-4 w-4" />}
            SEO settings
          </span>
          {showSeoPanel
            ? <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            : <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />}
        </button>
        {showSeoPanel && (
          <div className="space-y-4 border-t border-[var(--border)] p-4">
            <div>
              <label htmlFor="blog-meta-title" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                Meta title <span className="font-mono font-normal text-[var(--text-muted)]">({metaTitle.length}/70)</span>
              </label>
              <input id="blog-meta-title" value={metaTitle} onChange={e => setMetaTitle(e.target.value.slice(0, 70))} placeholder={title || 'Page title'}
                className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none" />
            </div>
            <div>
              <label htmlFor="blog-meta-desc" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                Meta description <span className="font-mono font-normal text-[var(--text-muted)]">({metaDescription.length}/180)</span>
              </label>
              <textarea id="blog-meta-desc" value={metaDescription} onChange={e => setMetaDescription(e.target.value.slice(0, 180))} rows={2}
                placeholder={excerpt || 'Brief page description for search results'}
                className="w-full resize-none rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none" />
            </div>
            <SeoPreview
              title={metaTitle || title}
              description={metaDescription || excerpt}
              url={`${process.env.NEXT_PUBLIC_APP_URL || 'https://propcinity.in'}/blogs/${slug || 'your-post'}`}
            />
            <div>
              <label htmlFor="blog-canonical-url" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Canonical URL</label>
              <input id="blog-canonical-url" value={canonicalUrl} onChange={e => setCanonicalUrl(e.target.value)} placeholder="https://propcinity.in/blogs/..."
                className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none" />
            </div>
            <div>
              <ImageUploadField
                id="blog-og-image"
                value={ogImage}
                onChange={setOgImage}
                label="OG image"
                placeholder={coverImage || 'https://...'}
                onUpload={handleImageUpload}
              />
            </div>
            <div>
              <label htmlFor="blog-keyword-input" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Keywords</label>
              <div className="mb-2 flex items-center gap-2">
                <input id="blog-keyword-input" value={keywordInput} onChange={e => setKeywordInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addKeyword(); } }}
                  placeholder="Add keyword"
                  className="flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none" />
                <button type="button" onClick={addKeyword} className="rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3 py-2 text-xs font-semibold text-white">Add</button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {keywords.map(k => (
                  <span key={k} className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                    {k}
                    <button type="button" aria-label={`Remove keyword ${k}`} onClick={() => removeKeyword(k)} className="hover:text-[var(--danger)]">&times;</button>
                  </span>
                ))}
              </div>
            </div>

            {/* SEO checklist */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {seoScore.map(item => (
                <div key={item.label} className={`rounded-[var(--radius-xs)] p-2 text-xs font-semibold ${item.check ? 'bg-[var(--success-light)] text-[var(--success)]' : 'bg-[var(--warning-light)] text-[var(--warning)]'}`}>
                  <span className="inline-flex items-center gap-1">
                    {item.check
                      ? <Check className="h-3 w-3" aria-hidden="true" />
                      : <X className="h-3 w-3" aria-hidden="true" />}
                    {item.label}{item.value ? `: ${item.value}` : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* FAQ Panel */}
      <div className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        <button
          type="button"
          onClick={() => setShowFaqPanel(!showFaqPanel)}
          className="flex w-full items-center justify-between bg-[var(--surface-raised)]/60 px-4 py-3 transition-colors duration-150 hover:bg-[var(--surface-raised)]"
        >
          <span className="text-sm font-bold text-[var(--text-primary)]">
            FAQ schema (<span className="font-mono">{faqItems.length}</span> items)
          </span>
          {showFaqPanel
            ? <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            : <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />}
        </button>
        {showFaqPanel && (
          <div className="space-y-3 border-t border-[var(--border)] p-4">
            {faqItems.map((item, i) => (
              <div key={i} className="flex items-start gap-2 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="flex-1 space-y-2">
                  <input
                    aria-label={`FAQ ${i + 1} question`}
                    value={item.question}
                    onChange={e => updateFaqItem(i, 'question', e.target.value)}
                    placeholder="Question"
                    className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                  />
                  <textarea
                    aria-label={`FAQ ${i + 1} answer`}
                    value={item.answer}
                    onChange={e => updateFaqItem(i, 'answer', e.target.value)}
                    placeholder="Answer"
                    rows={2}
                    className="w-full resize-none rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                  />
                </div>
                <button type="button" aria-label={`Remove FAQ ${i + 1}`} onClick={() => removeFaqItem(i)} className="mt-1 flex-shrink-0 p-1 text-[var(--text-muted)] hover:text-[var(--danger)]">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <button type="button" onClick={addFaqItem} className="flex items-center gap-1 text-xs font-semibold text-[var(--primary-strong)] hover:underline">
              <Plus className="h-3.5 w-3.5" /> Add FAQ
            </button>
          </div>
        )}
      </div>

      {/* Submit */}
      <div className="flex items-center justify-between border-t border-[var(--border)] pt-4">
        <button
          type="button"
          onClick={() => router.back()}
          className="px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] transition-colors duration-150 hover:text-[var(--text-primary)]"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={isSubmitting || !title || !slug || !contentHtml || contentHtml === '<p></p>'}
          className="rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isSubmitting ? 'Saving...' : isEditing ? 'Update post' : 'Create post'}
        </button>
      </div>
    </div>
  );
}


