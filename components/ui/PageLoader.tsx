'use client';

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const subscribe = () => () => {};

export default function PageLoader() {
  // false during SSR/hydration, true once running in the browser.
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);

  if (!mounted) return null;

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[var(--background)]"
    >
      <div className="flex flex-col items-center gap-3.5">
        <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-sm)]">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-6 w-6 text-[var(--text-primary)]">
            <rect x="2.5" y="2.5" width="19" height="19" rx="3" stroke="currentColor" strokeWidth="2" />
            <path d="M8.5 17V7H13.5C15.4 7 16.75 8.15 16.75 9.95C16.75 11.75 15.4 12.9 13.5 12.9H8.5" stroke="var(--primary)" strokeWidth="2.2" strokeLinecap="square" />
            <rect x="14.5" y="14.5" width="3" height="3" fill="var(--primary)" />
          </svg>
        </div>
        <p className="text-xs font-medium text-[var(--text-secondary)]">
          Loading Propcinity
        </p>
      </div>
    </div>,
    document.body,
  );
}
