import Link from 'next/link';
import { Home, Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="architectural-grid flex min-h-[80vh] items-center justify-center bg-[var(--background)] px-4 py-16">
      <main className="w-full max-w-md rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center shadow-[var(--shadow)] sm:p-10">
        <p className="font-mono text-xs font-semibold text-[var(--primary-strong)]">
          Status 404
        </p>
        <p
          className="mt-2 font-mono text-6xl font-bold tracking-tight text-[var(--text-primary)] sm:text-7xl"
          aria-hidden="true"
        >
          404
        </p>
        <h1
          className="mt-4 text-2xl font-bold text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Page Not Found
        </h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[var(--text-secondary)]">
          The page you are looking for does not exist or has been moved. Return home or browse verified Pune projects.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-5 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-primary)] transition-colors duration-150 hover:bg-[#AE2E00]"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            Back to Home
          </Link>
          <Link
            href="/explore"
            className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-5 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-raised)]"
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            Explore Projects
          </Link>
        </div>
      </main>
    </div>
  );
}
