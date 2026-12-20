'use client';

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { BrandMark } from "@/components/brand/BrandLogo";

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
        <div className="flex h-12 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 shadow-[var(--shadow-sm)]">
          <BrandMark className="h-5" priority />
        </div>
        <p className="text-xs font-medium text-[var(--text-secondary)]">
          Loading Propcinity
        </p>
      </div>
    </div>,
    document.body,
  );
}
