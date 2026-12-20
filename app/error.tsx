'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import * as Sentry from '@sentry/nextjs';
import { AlertCircle } from 'lucide-react';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--background)] p-4">
      <div className="w-full max-w-md rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center shadow-[var(--shadow-sm)]">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--danger)]/25 bg-[var(--danger-light)] text-[var(--danger)]">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1
          className="mb-2 text-2xl font-bold text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          This page failed to load
        </h1>
        <p className="mx-auto mb-6 text-sm leading-relaxed text-[var(--text-secondary)]">
          An unexpected application error interrupted rendering. Reload this view to retry, or return to the homepage.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AE2E00]"
          >
            Reload page
          </button>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-5 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--text-primary)]"
          >
            Go to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
