'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'

interface EditableEditorialPageProps {
  badgeLabel: string
  badgeTone?: 'primary' | 'success'
  title: string
  sanitizedHtml: string
  contactEmail?: string
  showMetaBar?: boolean
}

export default function EditableEditorialPage({
  badgeLabel,
  badgeTone = 'primary',
  title,
  sanitizedHtml,
  contactEmail,
  showMetaBar = false,
}: EditableEditorialPageProps) {
  const router = useRouter()

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <header className="architectural-grid border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
          <button
            type="button"
            onClick={() => router.back()}
            className="mb-6 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </button>

          <div className="space-y-2">
            <h1
              className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {title}
            </h1>
            <p
              className={`text-sm font-medium ${
                badgeTone === 'success' ? 'text-[var(--success)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {badgeLabel}
            </p>
          </div>

          {showMetaBar && (
            <dl className="mt-7 grid grid-cols-1 gap-px overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--border)] sm:grid-cols-2">
              <div className="bg-[var(--background)] px-4 py-3">
                <dt className="text-xs text-[var(--text-muted)]">Applies to</dt>
                <dd className="mt-0.5 text-xs font-semibold text-[var(--text-primary)]">
                  Propcinity.in and mobile web
                </dd>
              </div>
              {contactEmail && (
                <div className="bg-[var(--background)] px-4 py-3">
                  <dt className="text-xs text-[var(--text-muted)]">Contact</dt>
                  <dd className="mt-0.5 font-mono text-xs font-semibold text-[var(--primary-strong)]">
                    <a href={`mailto:${contactEmail}`} className="hover:underline">
                      {contactEmail}
                    </a>
                  </dd>
                </div>
              )}
            </dl>
          )}
        </div>
      </header>

      <main className="long-form mx-auto max-w-3xl px-4 py-10 pb-20 sm:px-6 sm:py-12">
        <article
          className="prose prose-sm sm:prose-base max-w-[68ch] space-y-4 text-[var(--text-secondary)]
            [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-[var(--text-primary)]
            [&_h3]:mt-5 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-[var(--text-primary)]
            [&_p]:leading-relaxed [&_a]:text-[var(--primary-strong)] [&_a]:underline
            [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-5
            [&_strong]:text-[var(--text-primary)]"
          dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
        />

        <nav
          aria-label="Legal and company pages"
          className="mt-12 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--border)] pt-6 text-sm text-[var(--text-muted)]"
        >
          <Link href="/about" className="inline-flex min-h-11 items-center hover:text-[var(--primary-strong)] hover:underline">
            About
          </Link>
          <Link href="/privacy-policy" className="inline-flex min-h-11 items-center hover:text-[var(--primary-strong)] hover:underline">
            Privacy Policy
          </Link>
          <Link href="/terms-and-conditions" className="inline-flex min-h-11 items-center hover:text-[var(--primary-strong)] hover:underline">
            Terms &amp; Conditions
          </Link>
          <Link href="/cookies" className="inline-flex min-h-11 items-center hover:text-[var(--primary-strong)] hover:underline">
            Cookie Policy
          </Link>
          <Link href="/contact" className="inline-flex min-h-11 items-center hover:text-[var(--primary-strong)] hover:underline">
            Contact
          </Link>
        </nav>
      </main>
    </div>
  )
}
