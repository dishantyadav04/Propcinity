'use client';

import { useEffect, useState } from 'react';

/**
 * The homepage is a server component; only the live project count needs the client.
 * One shared promise keeps desktop and mobile reads from double-fetching.
 */
let countPromise: Promise<number> | null = null;

function fetchProjectCount(): Promise<number> {
  if (!countPromise) {
    countPromise = fetch('/api/projects/count')
      .then(res => res.json())
      .then(data => (typeof data?.count === 'number' ? data.count : 0))
      .catch(() => 0);
  }
  return countPromise;
}

function useProjectCount(): number | null {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetchProjectCount().then(value => {
      if (alive) setCount(value);
    });
    return () => {
      alive = false;
    };
  }, []);

  return count;
}

/**
 * Compact architectural specification bar placed directly in the hero.
 * Reports only verified platform facts (live published project count + zero buyer fee).
 */
export function DesktopStats() {
  const projectCount = useProjectCount();

  return (
    <dl className="grid grid-cols-2 gap-6 border-t border-[var(--border)] pt-6 sm:grid-cols-3">
      {projectCount !== 0 && (
        <div>
          <dt className="text-xs font-medium text-[var(--text-muted)]">Scored projects</dt>
          <dd
            className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)]"
          >
            {projectCount === null ? '—' : `${projectCount}+`}
          </dd>
        </div>
      )}
      <div>
        <dt className="text-xs font-medium text-[var(--text-muted)]">Buyer brokerage</dt>
        <dd className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)]">
          ₹0
        </dd>
      </div>
      <div className="col-span-2 sm:col-span-1">
        <dt className="text-xs font-medium text-[var(--text-muted)]">Compliance check</dt>
        <dd className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)]">
          MahaRERA
        </dd>
      </div>
    </dl>
  );
}

/** Retained export for layout compatibility; the responsive DesktopStats strip handles all viewports. */
export function MobileStats() {
  return null;
}
