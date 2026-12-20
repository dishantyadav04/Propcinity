'use client';

import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';
import { AlertCircle } from 'lucide-react';

export default function GlobalError({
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
    <html lang="en">
      <body className="font-sans antialiased bg-[var(--background)] text-[var(--text-primary)]">
        <div className="flex min-h-screen items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center shadow-[var(--shadow-sm)]">
            <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--danger)]/25 bg-[var(--danger-light)] text-[var(--danger)]">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1
              className="mb-2 text-2xl font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Application error
            </h1>
            <p className="mx-auto mb-6 text-sm leading-relaxed text-[var(--text-secondary)]">
              The application encountered an unexpected error and could not finish loading. Retry below or refresh your browser.
            </p>
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AE2E00]"
            >
              Reload application
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
