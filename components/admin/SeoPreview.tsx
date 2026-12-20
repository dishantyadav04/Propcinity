import {
  SEO_DESCRIPTION_MAX,
  SEO_DESCRIPTION_MIN,
  SEO_TITLE_MAX,
  SEO_TITLE_MIN,
  SeoLengthStatus,
  seoLengthStatus,
  truncateForSearch,
} from '@/lib/seo-preview'

interface Props { title: string; description: string; url: string }

const STATUS_CLASS: Record<SeoLengthStatus, string> = {
  empty: 'text-[var(--danger)]',
  short: 'text-[var(--warning)]',
  good: 'text-[var(--success)]',
  long: 'text-[var(--danger)]',
}

export default function SeoPreview({ title, description, url }: Props) {
  const t = title.trim()
  const d = description.trim()
  const shownTitle = truncateForSearch(t, SEO_TITLE_MAX) || 'Page title'
  const shownDesc =
    truncateForSearch(d, SEO_DESCRIPTION_MAX) ||
    'Add a meta description so search engines show a useful snippet.'
  return (
    <div className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <p className="text-xs font-semibold text-[var(--text-secondary)]">Search result preview</p>
      <div>
        <p className="truncate font-mono text-xs text-[#4d5156]">{url}</p>
        <p className="text-lg leading-snug text-[#1a0dab]">{shownTitle}</p>
        <p className="text-sm text-[#4d5156]">{shownDesc}</p>
      </div>
      <p className="text-xs text-[var(--text-muted)]">
        Title{' '}
        <span className={`font-mono font-semibold ${STATUS_CLASS[seoLengthStatus(t.length, SEO_TITLE_MIN, SEO_TITLE_MAX)]}`}>
          {t.length}/{SEO_TITLE_MAX}
        </span>
        {' · '}Description{' '}
        <span className={`font-mono font-semibold ${STATUS_CLASS[seoLengthStatus(d.length, SEO_DESCRIPTION_MIN, SEO_DESCRIPTION_MAX)]}`}>
          {d.length}/{SEO_DESCRIPTION_MAX}
        </span>
      </p>
    </div>
  )
}
