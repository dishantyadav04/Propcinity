'use client';

import { useState, useEffect, useId, useRef, useCallback } from "react";
import Image from "next/image";
import { Project } from "@/types/project";
import { X, Scale, Trash2, ChevronUp, ChevronDown } from "lucide-react";
import Link from "next/link";
import { formatINR } from "@/lib/finance-calculations";
import { usePathname } from "next/navigation";

import { storage, STORAGE_KEYS } from "@/lib/storage";
import { MAX_COMPARE_PROJECTS } from "@/lib/guest-config";
import { toast } from "sonner";

const MAX_COMPARE = MAX_COMPARE_PROJECTS;
const DESKTOP_QUERY = '(min-width: 768px)';

export default function CompareBar() {
  const [compareItems, setCompareItems] = useState<Project[]>([]);
  // Mobile starts as the compact pill; desktop starts expanded.
  // Reading window in the initializer is safe: this component is loaded with ssr:false.
  const [isExpanded, setIsExpanded] = useState<boolean>(
    () => typeof window !== 'undefined' && window.matchMedia(DESKTOP_QUERY).matches
  );
  const pathname = usePathname();
  const lastScrollY = useRef(0);
  const panelId = useId();

  // Ignore auto-collapse for a moment after the user manually expands, otherwise the very next
  // scroll tick collapses the bar again and it flickers open/shut.
  const ignoreCollapseUntil = useRef(0);
  const rafId = useRef<number | null>(null);

  const expandBar = useCallback(() => {
    ignoreCollapseUntil.current = Date.now() + 800;
    lastScrollY.current = window.scrollY;
    setIsExpanded(true);
  }, []);

  // Auto-collapse when the user scrolls down. Throttled to one check per frame, and
  // setState only runs when the value actually changes.
  useEffect(() => {
    lastScrollY.current = window.scrollY;
    const check = () => {
      rafId.current = null;
      // Mobile: URL-bar resize and momentum scroll fire scroll events constantly.
      // Auto-collapsing here is what made the bar flicker. Never auto-collapse on mobile.
      if (!window.matchMedia(DESKTOP_QUERY).matches) {
        lastScrollY.current = window.scrollY;
        return;
      }
      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const currentY = Math.min(Math.max(window.scrollY, 0), maxY); // clamp iOS rubber-banding
      const delta = currentY - lastScrollY.current;
      if (Math.abs(delta) < 20) return; // tiny movement, keep the baseline
      if (delta > 0 && currentY > 100 && Date.now() > ignoreCollapseUntil.current) {
        setIsExpanded(prev => (prev ? false : prev));
      }
      lastScrollY.current = currentY;
    };
    const onScroll = () => {
      if (rafId.current === null) rafId.current = requestAnimationFrame(check);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId.current !== null) cancelAnimationFrame(rafId.current);
    };
  }, []);

  useEffect(() => {
    const load = () => {
      const items = storage.get<Project[]>(STORAGE_KEYS.COMPARE_ITEMS, []);
      setCompareItems(items);
    };
    load();
    window.addEventListener('compareUpdated', load);
    return () => window.removeEventListener('compareUpdated', load);
  }, []);


  const removeItem = (id: string) => {
    const updated = compareItems.filter(item => item.id !== id);
    storage.set(STORAGE_KEYS.COMPARE_ITEMS, updated);
    setCompareItems(updated);
    window.dispatchEvent(new Event('compareUpdated'));
  };

  const clearAll = () => {
    const previous = [...compareItems];
    storage.set(STORAGE_KEYS.COMPARE_ITEMS, []);
    setCompareItems([]);
    window.dispatchEvent(new Event('compareUpdated'));
    if (previous.length > 0) {
      toast('Cleared comparison list', {
        duration: 6000,
        action: {
          label: 'Undo',
          onClick: () => {
            storage.set(STORAGE_KEYS.COMPARE_ITEMS, previous);
            setCompareItems(previous);
            window.dispatchEvent(new Event('compareUpdated'));
          },
        },
      });
    }
  };

  // Don't show on compare page itself
  if (pathname === '/compare') return null;
  const isProjectDetail = /^\/projects\/[^/]+$/.test(pathname);

  const hasItems = compareItems.length > 0;
  const showPill = hasItems && !isExpanded;
  const showPanel = hasItems && isExpanded;

  const statusMessage = !hasItems
    ? 'Compare list is empty'
    : `${compareItems.length} project${compareItems.length !== 1 ? 's' : ''} in compare`;

  // Keep the status region mounted even when the bar is empty, so removing the
  // last project is still announced.
  // Both layers stay mounted in the same grid cell and only fade/slide with CSS transitions.
  // No unmount, so there is never an empty frame, and the pill and panel share one bottom edge.
  const layerBase = 'col-start-1 row-start-1 self-end transform-gpu transition-[opacity,transform,visibility] duration-200 ease-out';
  const layerShown = 'visible pointer-events-auto translate-y-0 opacity-100';
  const layerHidden = 'invisible pointer-events-none translate-y-2 opacity-0';

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {statusMessage}
      </p>
      <div className={`pointer-events-none fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-0 right-0 z-[45] justify-center px-2 pb-2 sm:px-4 md:bottom-0 ${isProjectDetail ? 'hidden lg:flex' : 'flex'}`}>
        <div className="grid w-full max-w-3xl grid-cols-1">
            {/* Collapsed pill. `invisible` also removes it from tab order and the a11y tree. */}
            <button
              type="button"
              onClick={expandBar}
              aria-expanded={isExpanded}
              aria-controls={panelId}
              aria-label={`Expand compare bar, ${statusMessage}`}
              className={`${layerBase} ${showPill ? layerShown : layerHidden}
                flex w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-white/10
                bg-[var(--surface-dark)] px-5 py-2.5 text-sm font-bold text-white shadow-[var(--shadow-lg)]`}
            >
              <Scale className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
              {compareItems.length} project{compareItems.length !== 1 ? 's' : ''} in compare
              <ChevronUp className="h-4 w-4 text-white/60" aria-hidden="true" />
            </button>

            {/* Expanded panel. Solid white: no backdrop-blur on a fixed, animating element. */}
            <div
              id={panelId}
              className={`${layerBase} ${showPanel ? layerShown : layerHidden}
                overflow-hidden rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)]`}
            >
              {/* Header row */}
              <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2">
                <div className="flex items-center gap-2">
                  <Scale className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    Compare <span className="font-mono">({compareItems.length}/{MAX_COMPARE})</span>
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={clearAll}
                    type="button"
                    aria-label="Clear all projects from compare"
                    title="Clear all"
                    className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)]
                      bg-[var(--surface)] text-[var(--text-secondary)] transition-colors duration-150
                      hover:border-[var(--danger)] hover:bg-[var(--danger-light)] hover:text-[var(--danger)]
                      focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--danger)]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    onClick={() => setIsExpanded(false)}
                    type="button"
                    aria-label="Collapse compare bar"
                    aria-expanded={isExpanded}
                    aria-controls={panelId}
                    title="Collapse"
                    className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)]
                      bg-[var(--surface)] text-[var(--text-secondary)] transition-colors duration-150
                      hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]
                      focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]"
                  >
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Content */}
              <div className="flex flex-col items-stretch gap-3 p-3 sm:flex-row sm:items-center">
                {/* Project slots */}
                <div className="scrollbar-hide flex w-full min-w-0 items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
                    {compareItems.map(item => {
                      const minPrice = (item.unitConfigs || []).length
                        ? Math.min(...item.unitConfigs.map(u => u.price)) : 0;
                      return (
                        <div
                          key={item.id}
                          className="relative flex flex-shrink-0 items-center gap-2 rounded-[var(--radius-xs)]
                            border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 pr-7"
                        >
                          <div className="relative h-7 w-7 flex-shrink-0 overflow-hidden rounded-[var(--radius-xs)] bg-[var(--surface-raised)]">
                            {item.images?.[0] && (
                              <Image
                                src={item.images[0]}
                                alt={item.name}
                                fill
                                className="object-cover"
                                sizes="28px"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="max-w-[90px] truncate text-xs font-bold text-[var(--text-primary)]">{item.name}</p>
                            <p className="font-mono text-xs font-semibold text-[var(--primary-strong)]">{formatINR(minPrice)}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            aria-label={`Remove ${item.name} from compare`}
                            className="absolute right-0.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center
                              rounded-[var(--radius-xs)] text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--danger-light)] hover:text-[var(--danger)]"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}

                    {/* Show ONE empty slot if below max */}
                    {compareItems.length < MAX_COMPARE && (
                      <Link
                        href="/explore"
                        className="flex flex-shrink-0 items-center gap-1 whitespace-nowrap rounded-[var(--radius-xs)]
                          border border-dashed border-[var(--border-strong)] px-3 py-2 text-xs font-semibold
                          text-[var(--text-muted)] transition-colors duration-150 hover:border-[var(--primary-strong)]
                          hover:text-[var(--primary-strong)]"
                      >
                        + Add
                      </Link>
                    )}
                </div>

                {/* Compare button — always visible */}
                <Link
                  href="/compare"
                  aria-disabled={compareItems.length < 2}
                  tabIndex={compareItems.length < 2 ? -1 : undefined}
                  className={`flex w-full flex-shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-xs)]
                    px-4 py-2.5 text-sm font-semibold transition-colors duration-150 sm:w-auto ${
                    compareItems.length >= 2
                      ? 'bg-[var(--primary-strong)] text-white shadow-[var(--shadow-primary)] hover:bg-[var(--primary-hover)]'
                      : 'pointer-events-none bg-[var(--surface-raised)] text-[var(--text-muted)]'
                  }`}
                >
                  <span>Compare</span>
                </Link>
              </div>

              {compareItems.length < 2 && (
                <p className="px-4 pb-3 text-center text-xs font-medium text-[var(--text-muted)]">
                  Add {2 - compareItems.length} more project{compareItems.length === 1 ? '' : 's'} to compare
                </p>
              )}
            </div>
        </div>
      </div>
    </>
  );
}
