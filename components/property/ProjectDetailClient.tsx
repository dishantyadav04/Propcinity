'use client';

import React, { useEffect, useState, useRef, useMemo } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { Project, UnitConfig } from "@/types/project";
import type { ReraProjectDossier } from "@/lib/rera/types";
import type { UserIntent } from "@/types/user";
const GallerySlider = dynamic(() => import("@/components/property/GallerySlider"), {
  ssr: false,
  loading: () => <div className="aspect-[4/3] w-full shimmer rounded-[var(--radius)]" />,
});
const FinanceTab = dynamic(() => import("@/components/property/FinanceTab"), {
  loading: () => <div className="h-64 w-full shimmer rounded-[var(--radius)]" />,
});
const ReraSection = dynamic(() => import("@/components/property/ReraSection"), {
  loading: () => (
    <div className="space-y-5" aria-busy="true" aria-label="Loading MahaRERA dossier">
      <div className="h-12 w-full shimmer rounded-[var(--radius-sm)]" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className={`h-20 shimmer rounded-[var(--radius-sm)] ${i === 4 ? 'col-span-2 sm:col-span-1' : ''}`} />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-44 shimmer rounded-[var(--radius-sm)]" />
        <div className="h-44 shimmer rounded-[var(--radius-sm)]" />
      </div>
    </div>
  ),
});
const LocationSection = dynamic(() => import("@/components/map/LocationSection"), {
  ssr: false,
  loading: () => <div className="h-72 w-full shimmer rounded-[var(--radius)]" />,
});
const LeadQualificationSheet = dynamic(() => import("@/components/conversion/LeadQualificationSheet"), {
  ssr: false,
});
const AskAIModal = dynamic(() => import("@/components/ai/AskAIModal"), {
  ssr: false,
});
import { isFinanceSectionHash, isReraSectionHash, resolveProjectTabHash, type ProjectTabId } from "@/lib/project-tabs";
import InsightsPanel from "@/components/property/InsightsPanel";
import AmenityGrid from "@/components/property/AmenityGrid";
import UnitConfigCard from "@/components/property/UnitConfigCard";
import ConsultationCTA from "@/components/conversion/ConsultationCTA";
import LazySection from "@/components/ui/LazySection";
import { centerItemInScrollStrip } from "@/lib/scroll-strip";
import BenchmarkBadge from "@/components/property/BenchmarkBadge";
import type { PriceBenchmark } from "@/lib/price-benchmark";
import PageLoader from "@/components/ui/PageLoader";
import { useGuestMode } from "@/hooks/useGuestMode";
import { GUEST_LIMITS, MAX_COMPARE_PROJECTS } from "@/lib/guest-config";
import GuestGate from "@/components/ui/GuestGate";
import { formatINR } from "@/lib/finance-calculations";
import { canonicalUrl } from "@/lib/seo";
import { addToCompare } from "@/lib/utils";
import {
  MapPin, Share2, ShieldCheck, Download,
  ChevronLeft, ChevronRight, CheckCircle2, XCircle, X, ZoomIn,
  Building2, Home, CalendarDays, Layers, ArrowLeft, Check, Lock,
  Car, TriangleAlert, LayoutGrid, Landmark,
  Scale, IndianRupee, QrCode, MessageSquareText, Bookmark
} from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { storage, STORAGE_KEYS } from "@/lib/storage";
import { INTENT_EVENT } from "@/lib/cloud-sync";
import { AUTH_SIGNUP_HREF } from "@/lib/auth-links";
import { evaluateProjectFit } from "@/lib/fit-checks";
import { planFunding, type FundingVerdict } from "@/lib/finance-engine";
import { selectTargetUnit } from "@/lib/property-score";
import { useFinanceProfile } from "@/hooks/useFinanceProfile";
import FinanceProfileForm from "@/components/finance/FinanceProfileForm";
import MatchBreakdown from "@/components/property/MatchBreakdown";
import { useDashboardMembership } from "@/hooks/useDashboardMembership";
import TimelineSection from "@/components/property/TimelineSection";

// ── Tab definitions ────────────────────────────────────────
interface ProjectTabDef {
  id: ProjectTabId;
  label: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

const ALL_TABS: ProjectTabDef[] = [
  { id: 'overview', label: 'Overview & Fit', icon: LayoutGrid },
  { id: 'pricing', label: 'Pricing', icon: IndianRupee },
  { id: 'floor-plans', label: 'Plans & Amenities', icon: Layers },
  { id: 'location', label: 'Location', icon: MapPin },
  { id: 'builder', label: 'Legal & Builder', icon: Building2 },
];

const TAB_ACTIVE_CLASS =
  'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]';
const TAB_INACTIVE_CLASS =
  'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]';

// ── PlanImageGallery component ────────────────────────────
function PlanImageGallery({
  images,
  labels,
  label,
}: {
  images: string[];
  labels?: string[];
  label: string;
}) {
  const [lightboxIndex, setLightboxIndex] = React.useState<number | null>(null);

  return (
    <>
      <AnimatePresence>
        {lightboxIndex !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setLightboxIndex(null)}
          >
            <motion.div
              initial={{ scale: 0.92 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.92 }}
              className="relative max-w-3xl w-full bg-white rounded-[var(--radius-lg)] overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--border)]">
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  {labels?.[lightboxIndex] ?? label}
                  <span className="ml-2 text-[var(--text-muted)] font-normal text-xs">
                    {lightboxIndex + 1} / {images.length}
                  </span>
                </p>
                <div className="flex items-center gap-2">
                  {images.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setLightboxIndex(i => i! > 0 ? i! - 1 : images.length - 1)}
                        className="p-2 hover:bg-[var(--surface-raised)] rounded-full text-[var(--text-secondary)]"
                        aria-label="Previous plan"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setLightboxIndex(i => i! < images.length - 1 ? i! + 1 : 0)}
                        className="p-2 hover:bg-[var(--surface-raised)] rounded-full text-[var(--text-secondary)]"
                        aria-label="Next plan"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(null)}
                    className="p-2 hover:bg-[var(--surface-raised)] rounded-full"
                    aria-label="Close lightbox"
                  >
                    <X className="w-4 h-4 text-[var(--text-secondary)]" />
                  </button>
                </div>
              </div>
              <div className="p-4 bg-[var(--surface-raised)]">
                <div className="relative w-full h-[70vh]">
                  <Image
                    src={images[lightboxIndex]}
                    alt={labels?.[lightboxIndex] ?? label}
                    fill
                    sizes="(max-width: 768px) 92vw, 896px"
                    className="object-contain rounded-[var(--radius-xs)]"
                  />
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex gap-3 overflow-x-auto scrollbar-hide pb-2">
        {images.map((img, idx) => (
          <button
            type="button"
            key={idx}
            aria-label={`Enlarge ${labels?.[idx] ?? `${label} ${idx + 1}`}`}
            className="group relative h-40 w-52 flex-shrink-0 cursor-pointer overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)] text-left"
            onClick={() => setLightboxIndex(idx)}
          >
            <Image
              src={img}
              alt={labels?.[idx] ?? `${label} ${idx + 1}`}
              fill
              sizes="208px"
              className="object-contain p-2 transition-opacity duration-150 group-hover:opacity-90"
            />
            <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/20">
              <div className="flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-white/95 px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] opacity-0 shadow transition-opacity group-hover:opacity-100">
                <ZoomIn className="h-3 w-3" aria-hidden="true" /> Enlarge
              </div>
            </div>
            {labels?.[idx] && (
              <div className="absolute bottom-0 left-0 right-0 truncate bg-[#161513]/75 px-2 py-1 text-xs font-semibold text-white">
                {labels[idx]}
              </div>
            )}
          </button>
        ))}
      </div>
    </>
  );
}

// ── Construction status display ────────────────────────────
function constructionLabel(status: string, percent: number | null): string {
  if (status === 'ready_to_move') return 'Ready to Move'
  if (status === 'pre_launch') return 'Pre Launch'
  if (status === 'new_launch') return 'New Launch (3+ yrs)'
  return typeof percent === 'number' ? `Under Construction (${percent}%)` : 'Under Construction'
}

function possessionLabel(possessionDate: string | null | undefined): string {
  if (!possessionDate) return 'Not provided'
  const now = new Date()
  const d = new Date(possessionDate)
  if (Number.isNaN(d.getTime())) return 'Not provided'
  const months = Math.round((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24 * 30))
  if (months <= 0) return 'Ready to Move'
  if (months <= 12) return 'Within 1 Year'
  if (months <= 24) return '1-2 Years'
  if (months <= 60) return '3-5 Years'
  return '5+ Years'
}

export default function ProjectDetailClient({
  project,
  benchmark,
  initialReraDossiers,
}: {
  project: Project;
  benchmark?: PriceBenchmark | null;
  initialReraDossiers?: Record<string, ReraProjectDossier>;
}) {
  const router = useRouter();
  const { isGuest: isGuestRaw, isChecking } = useGuestMode();
  const isGuest = !isChecking && isGuestRaw;
  const {
    finance,
    update: updateFinance,
    saveToAccount,
    setSaveToAccount,
    ready: financeReady,
  } = useFinanceProfile();
  const [isQualificationOpen, setIsQualificationOpen] = useState(false);
  const [isAIModalOpen, setIsAIModalOpen] = useState(false);
  const [selectedUnit, setSelectedUnit] = useState<UnitConfig | undefined>();
  const [selectedFinanceUnitId, setSelectedFinanceUnitId] = useState<string>('');
  const [affordFormOpen, setAffordFormOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ProjectTabId>('overview');
  const [activeJumpSection, setActiveJumpSection] = useState<'finance' | 'rera' | null>(null);
  const [visitedTabs, setVisitedTabs] = useState<ProjectTabId[]>(['overview']);
  const [expandedFloorPlan, setExpandedFloorPlan] = useState<{ src: string; label: string } | null>(null);
  const [activePricingType, setActivePricingType] = useState('');
  const [isComparing, setIsComparing] = useState(false);
  const [userIntent, setUserIntent] = useState<UserIntent | null>(null);
  const { isShortlisted, toggleShortlist: toggleDashboard } = useDashboardMembership();
  const addedToDashboard = isShortlisted(project.id);
  const [forceMountFinance, setForceMountFinance] = useState(false);
  const [forceMountRera, setForceMountRera] = useState(() =>
    Boolean(initialReraDossiers && Object.keys(initialReraDossiers).length > 0),
  );
  const tabsRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const financeSectionRef = useRef<HTMLElement>(null);
  const reraSectionRef = useRef<HTMLElement>(null);
  const scrollSpyPausedRef = useRef(false);
  const scrollSpyTimerRef = useRef<number | null>(null);
  const jumpCleanupRef = useRef<(() => void) | null>(null);

  const pauseScrollSpy = (durationMs = 700) => {
    scrollSpyPausedRef.current = true;
    if (scrollSpyTimerRef.current !== null) {
      window.clearTimeout(scrollSpyTimerRef.current);
    }
    scrollSpyTimerRef.current = window.setTimeout(() => {
      scrollSpyPausedRef.current = false;
      scrollSpyTimerRef.current = null;
    }, durationMs);
  };

  useEffect(() => {
    return () => {
      jumpCleanupRef.current?.();
      if (scrollSpyTimerRef.current !== null) {
        window.clearTimeout(scrollSpyTimerRef.current);
      }
    };
  }, []);

  const centerTabButton = (key: string) => {
    const container = tabsRef.current;
    const tabEl = container?.querySelector<HTMLElement>(`[data-tab="${key}"]`);
    centerItemInScrollStrip(container, tabEl);
  };

  const scrollToStandaloneSection = (target: 'finance' | 'rera') => {
    // Always mount the Finance section before jumping to RERA too: otherwise
    // LazySection mounts FinanceTab mid-scroll (expanding height by ~1000px+)
    // and pushes #section-rera down so the scroll stops halfway inside Loan.
    setForceMountFinance(true);
    if (target === 'rera') setForceMountRera(true);
    setActiveJumpSection(target);
    pauseScrollSpy(2300);
    centerTabButton(target);

    jumpCleanupRef.current?.();

    const getTargetEl = () =>
      target === 'finance'
        ? financeSectionRef.current ?? document.getElementById('section-finance')
        : reraSectionRef.current ?? document.getElementById('section-rera');

    const getStickyOffset = () => (window.innerWidth >= 1024 ? 136 : 124);

    const alignToTarget = (behavior: ScrollBehavior) => {
      const el = getTargetEl();
      if (!el) return;
      const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - getStickyOffset()));
      window.scrollTo({ top, behavior });
    };

    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    let observer: ResizeObserver | null = null;
    let releaseTimer = 0;

    const cleanup = () => {
      if (cancelled) return;
      cancelled = true;
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      if (releaseTimer) window.clearTimeout(releaseTimer);
      observer?.disconnect();
      window.removeEventListener('wheel', cleanup);
      window.removeEventListener('touchstart', cleanup);
      window.removeEventListener('pointerdown', cleanup);
      if (jumpCleanupRef.current === cleanup) jumpCleanupRef.current = null;
    };
    jumpCleanupRef.current = cleanup;

    window.addEventListener('wheel', cleanup, { passive: true });
    window.addEventListener('touchstart', cleanup, { passive: true });
    window.addEventListener('pointerdown', cleanup, { passive: true });

    // Wait two frames so React commits forceMount before measuring target Y.
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        if (cancelled) return;
        alignToTarget('smooth');

        // If preceding lazy/async sections (e.g. FinanceTab offers) resize while
        // jumping to RERA, re-align cleanly until settled or user scrolls manually.
        if (target === 'rera' && typeof ResizeObserver !== 'undefined') {
          const observedEl = financeSectionRef.current ?? document.getElementById('section-finance');
          if (observedEl) {
            let lastHeight = observedEl.getBoundingClientRect().height;
            observer = new ResizeObserver(() => {
              if (cancelled) return;
              const nextHeight = observedEl.getBoundingClientRect().height;
              if (Math.abs(nextHeight - lastHeight) > 8) {
                lastHeight = nextHeight;
                alignToTarget('auto');
              }
            });
            observer.observe(observedEl);
          }
        }

        releaseTimer = window.setTimeout(cleanup, 2200);
      });
    });
  };

  const scrollToFinanceSection = () => scrollToStandaloneSection('finance');
  const scrollToReraSection = () => scrollToStandaloneSection('rera');

  const visibleTabs = useMemo(() => ALL_TABS, []);

  const handleOpenAI = () => {
    if (isGuest && GUEST_LIMITS.project.aiLocked) {
      toast('Create a free account to ask AI about this project', {
        action: { label: 'Sign up free', onClick: () => router.push(`${AUTH_SIGNUP_HREF}?next=${encodeURIComponent(`/projects/${project.slug}`)}`) }
      });
      return;
    }
    setIsAIModalOpen(true);
  };

  useEffect(() => {
    setActivePricingType('');
    const openSheet = (e: Event) => {
      const detail = (e as CustomEvent<{ unitConfig?: UnitConfig }>).detail;
      setSelectedUnit(detail?.unitConfig);
      setIsQualificationOpen(true);
    };
    const openAI = () => {
      if (isGuest && GUEST_LIMITS.project.aiLocked) {
        toast('Create a free account to ask AI about this project', {
          action: { label: 'Sign up free', onClick: () => router.push(`${AUTH_SIGNUP_HREF}?next=${encodeURIComponent(`/projects/${project.slug}`)}`) }
        });
        return;
      }
      setIsAIModalOpen(true);
    };
    window.addEventListener('open-qualification-sheet', openSheet);
    window.addEventListener('open-ai-modal', openAI);
    return () => {
      window.removeEventListener('open-qualification-sheet', openSheet);
      window.removeEventListener('open-ai-modal', openAI);
    };
  }, [isGuest, project.slug, router]);

  useEffect(() => {
    const checkCompare = () => {
      const items = storage.get<Project[]>(STORAGE_KEYS.COMPARE_ITEMS, []);
      setIsComparing(items.some((p) => p.id === project.id));
    };
    checkCompare();
    window.addEventListener('compareUpdated', checkCompare);
    return () => window.removeEventListener('compareUpdated', checkCompare);
  }, [project.id]);

  useEffect(() => {
    if (project && pricingTypeGroups.length > 0) {
      setActivePricingType(pricingTypeGroups[0][0]);
    }
  }, [project]);

  // Buyer preferences live in localStorage and can change on another device.
  useEffect(() => {
    const load = () => {
      setUserIntent(storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null));
    };
    load();
    window.addEventListener(INTENT_EVENT, load);
    return () => window.removeEventListener(INTENT_EVENT, load);
  }, []);

  // Reset per-project UI state when navigating between two projects
  useEffect(() => {
    if (!project) return;
    setActiveTab('overview');
    setActiveJumpSection(null);
    setVisitedTabs(['overview']);
    setExpandedFloorPlan(null);
    setSelectedUnit(undefined);
    setSelectedFinanceUnitId('');
    setAffordFormOpen(false);
    setIsQualificationOpen(false);
    setIsAIModalOpen(false);
    window.scrollTo(0, 0);
  }, [project.id]);

  // Sync deep-linked URL hashes (e.g. #location, #pricing, #finance, #bank-approvals, #rera)
  useEffect(() => {
    const syncFromHash = () => {
      if (isFinanceSectionHash(window.location.hash)) {
        scrollToStandaloneSection('finance');
        return;
      }
      if (isReraSectionHash(window.location.hash)) {
        scrollToStandaloneSection('rera');
        return;
      }
      const raw = resolveProjectTabHash(window.location.hash);
      if (raw && visibleTabs.some((t) => t.id === raw)) {
        setActiveJumpSection(null);
        setActiveTab(raw);
        setVisitedTabs((prev) => (prev.includes(raw) ? prev : [...prev, raw]));
      }
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleTabs]);

  // Highlight Loan & EMI or RERA Dossier when scrolled into those standalone sections
  useEffect(() => {
    let rafId = 0;
    const syncScrollSection = () => {
      rafId = 0;
      if (scrollSpyPausedRef.current) return;
      const threshold = window.innerWidth >= 1024 ? 180 : 160;
      const reraTop = reraSectionRef.current?.getBoundingClientRect().top ?? Infinity;
      const financeTop = financeSectionRef.current?.getBoundingClientRect().top ?? Infinity;
      if (reraTop <= threshold) {
        setActiveJumpSection((prev) => (prev === 'rera' ? prev : 'rera'));
      } else if (financeTop <= threshold) {
        setActiveJumpSection((prev) => (prev === 'finance' ? prev : 'finance'));
      } else {
        setActiveJumpSection((prev) => (prev === null ? prev : null));
      }
    };
    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(syncScrollSection);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (scrollSpyTimerRef.current !== null) {
        window.clearTimeout(scrollSpyTimerRef.current);
        scrollSpyTimerRef.current = null;
      }
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  // Lock background scroll while a unit plan is enlarged. Deferring the body
  // change with rAF keeps it out of the same frame as the fixed overlay mount,
  // which is what causes the flash/flicker on mobile browsers.
  useEffect(() => {
    if (!expandedFloorPlan) return;

    const originalOverflow = document.body.style.overflow;
    const frame = window.requestAnimationFrame(() => {
      document.body.style.overflow = 'hidden';
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpandedFloorPlan(null);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [expandedFloorPlan]);

  // Share with automatic clipboard fallback on desktop/browsers without Web Share API
  const handleShare = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : canonicalUrl(`/projects/${project.slug}`);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: project.name, url });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Project link copied to clipboard');
    } catch {
      toast('Copy the URL from your browser address bar to share');
    }
  };

  const handleToggleCompare = () => {
    const current = storage.get<Project[]>(STORAGE_KEYS.COMPARE_ITEMS, []);
    const exists = current.some((p) => p.id === project.id);
    if (!exists && current.length >= MAX_COMPARE_PROJECTS) {
      toast.error(`You can compare up to ${MAX_COMPARE_PROJECTS} projects`);
      return;
    }
    addToCompare(project);
    setIsComparing(!exists);
    toast(exists ? `Removed ${project.name} from compare` : `Added ${project.name} to compare`);
  };

  const handleAddToDashboard = () => {
    if (!project) return;
    const nowOn = toggleDashboard(project.id);
    if (nowOn && isGuest) {
      toast(`Saved ${project.name} to your local shortlist`, {
        action: { label: 'Sign up to sync', onClick: () => router.push(AUTH_SIGNUP_HREF) }
      });
      return;
    }
    toast(
      nowOn ? 'Saved to shortlist' : 'Removed from shortlist',
      !nowOn
        ? {
            duration: 6000,
            action: { label: 'Undo', onClick: () => { toggleDashboard(project.id); } },
          }
        : { icon: <Bookmark className="h-4 w-4 fill-current" aria-hidden="true" /> }
    );
  };

  const handleTabClick = (tabId: ProjectTabId, options?: { scrollToPanel?: boolean }) => {
    const nextIndex = visibleTabs.findIndex((t) => t.id === tabId);
    if (nextIndex === -1) return;
    setActiveJumpSection(null);
    pauseScrollSpy();
    if (tabId !== activeTab) {
      setActiveTab(tabId);
      setVisitedTabs((prev) => (prev.includes(tabId) ? prev : [...prev, tabId]));
    }

    // Center the active tab strictly along the horizontal axis.
    // Using scrollIntoView() on a sticky horizontal strip hijacks vertical scroll on mobile browsers.
    centerTabButton(tabId);

    if (panelRef.current) {
      const stickyOffset = window.innerWidth >= 1024 ? 136 : 116;
      const panelTop = panelRef.current.getBoundingClientRect().top;
      if (options?.scrollToPanel) {
        const top = Math.max(0, panelTop + window.scrollY - stickyOffset);
        window.scrollTo({ top, behavior: 'smooth' });
      } else if (panelTop < stickyOffset - 16) {
        // Snap immediately when already scrolled inside a tab so smooth scroll does not
        // collide with the tab height change on mobile and cause a visible bounce/flicker.
        const top = Math.max(0, panelTop + window.scrollY - stickyOffset);
        window.scrollTo({ top, behavior: 'auto' });
      }
    }
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let targetIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      targetIndex = (currentIndex + 1) % visibleTabs.length;
    } else if (event.key === 'ArrowLeft') {
      targetIndex = (currentIndex - 1 + visibleTabs.length) % visibleTabs.length;
    } else if (event.key === 'Home') {
      targetIndex = 0;
    } else if (event.key === 'End') {
      targetIndex = visibleTabs.length - 1;
    }
    if (targetIndex === null) return;
    event.preventDefault();
    const nextTab = visibleTabs[targetIndex];
    handleTabClick(nextTab.id);
    const nextButton = tabsRef.current?.querySelector<HTMLButtonElement>(`[data-tab="${nextTab.id}"]`);
    nextButton?.focus();
  };

  const stickyNavOrder: Array<ProjectTabId | 'finance' | 'rera'> = [
    ...visibleTabs.map((t) => t.id),
    'finance',
    'rera',
  ];
  const currentStickyKey: ProjectTabId | 'finance' | 'rera' =
    activeJumpSection ?? activeTab;
  const currentStickyIndex = Math.max(0, stickyNavOrder.indexOf(currentStickyKey));
  const canStepStickyPrev = currentStickyIndex > 0;
  const canStepStickyNext = currentStickyIndex < stickyNavOrder.length - 1;

  const stepStickySection = (delta: -1 | 1) => {
    const nextIdx = currentStickyIndex + delta;
    if (nextIdx < 0 || nextIdx >= stickyNavOrder.length) return;
    const target = stickyNavOrder[nextIdx];
    if (target === 'finance') {
      scrollToFinanceSection();
    } else if (target === 'rera') {
      scrollToReraSection();
    } else {
      handleTabClick(target, { scrollToPanel: activeJumpSection !== null });
    }
  };

  const pricingTypeGroups = React.useMemo(() => {
    if (!project?.unitConfigs?.length) return [] as [string, any[]][];
    return Array.from(
      project!.unitConfigs.reduce((map, unit) => {
        const typeStr = unit.type || 'Unit';
        const base = typeStr.match(/^(\d+(?:\.\d+)?(?:\s*BHK|RK)?)/i)?.[0]?.trim() || typeStr.split(/[-–(]/)[0].trim();
        if (!map.has(base)) map.set(base, []);
        map.get(base)!.push(unit);
        return map;
      }, new Map<string, any[]>())
    );
  }, [project?.unitConfigs]);

  const targetFinanceUnit = useMemo(() => {
    if (!project) return null;
    if (selectedFinanceUnitId) {
      const found = project.unitConfigs?.find((u) => u.id === selectedFinanceUnitId);
      if (found) return found;
    }
    return selectTargetUnit(project, userIntent) ?? project.unitConfigs?.[0] ?? null;
  }, [project, selectedFinanceUnitId, userIntent]);

  const aboveFoldPlan = useMemo(() => {
    if (!project || !targetFinanceUnit || !financeReady) return null;
    return planFunding(project, targetFinanceUnit, finance, {
      ratePct: finance.ratePct,
      tenureYears: finance.tenureYears,
    });
  }, [project, targetFinanceUnit, finance, financeReady]);

  if (!project) return null;

  const minPrice = project.unitConfigs?.length
    ? Math.min(...project.unitConfigs.map(u => u.price)) : 0;
  const maxPrice = project.unitConfigs?.length
    ? Math.max(...project.unitConfigs.map(u => u.price)) : 0;
  const configSummary = Array.from(new Set((project.unitConfigs || []).map(u =>
    (u.type || 'Unit').match(/^(\d+(?:\.\d+)?(?:\s*BHK|RK)?)/i)?.[0] || u.type || 'Unit'
  ))).join(', ');
  const areaMin = project.unitConfigs?.length ? Math.min(...project.unitConfigs.map(u => u.area)) : 0;
  const areaMax = project.unitConfigs?.length ? Math.max(...project.unitConfigs.map(u => u.area)) : 0;

  const fitSummary = evaluateProjectFit(project, userIntent as UserIntent | null, {
    finance: financeReady ? finance : null,
    unit: targetFinanceUnit,
  });

  const verdictCopy: Record<FundingVerdict, { label: string; cls: string }> = {
    ready: { label: 'Fits comfortably', cls: 'border-[var(--success)]/30 bg-[var(--success-light)] text-[var(--success)]' },
    tight: { label: 'Tight budget', cls: 'border-[var(--warning)]/30 bg-[var(--warning-light)] text-[var(--warning)]' },
    short: { label: 'Short on upfront cash', cls: 'border-[var(--danger)]/30 bg-[var(--danger-light)] text-[var(--danger)]' },
    not_eligible: { label: 'Loan unlikely', cls: 'border-[var(--danger)]/30 bg-[var(--danger-light)] text-[var(--danger)]' },
  };

  const formatReraStatus = (status?: string | null) =>
    status ? status.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'Not provided';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: project.name,
    description: project.description,
    url: canonicalUrl(`/projects/${project.slug}`),
    image: project.images?.[0],
    address: {
      '@type': 'PostalAddress',
      addressLocality: project.city,
      addressCountry: 'IN',
      streetAddress: project.location,
    },
    offers: project.unitConfigs.map(u => ({
      '@type': 'Offer',
      name: u.type || 'Unit',
      price: u.price,
      priceCurrency: 'INR',
    })),
  };

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />

      {/* ── Contextual Mobile Top Bar (replaces global TopHeader on < lg to reclaim 64px) ── */}
      <div className="lg:hidden h-14 px-2 flex justify-between items-center border-b border-[var(--border)] bg-[var(--surface)] sticky top-0 z-40">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Go back"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </button>
        <p className="font-bold text-[var(--text-primary)] text-sm truncate mx-2 flex-1" style={{ fontFamily: 'var(--font-display)' }}>
          {project.name}
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleShare}
            aria-label={`Share ${project.name}`}
            className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
          >
            <Share2 className="w-5 h-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              handleAddToDashboard();
            }}
            aria-pressed={addedToDashboard}
            aria-label={addedToDashboard ? `Remove ${project.name} from shortlist` : `Save ${project.name} to shortlist`}
            title={addedToDashboard ? 'Remove from shortlist' : 'Save to shortlist'}
            className={`flex h-11 w-11 items-center justify-center rounded-[var(--radius-xs)] transition-colors ${
              addedToDashboard
                ? 'bg-[var(--primary-light)] text-[var(--primary-strong)]'
                : 'text-[var(--text-secondary)] [@media(hover:hover)]:hover:bg-[var(--surface-raised)] [@media(hover:hover)]:hover:text-[var(--text-primary)]'
            }`}
          >
            <Bookmark className={`w-5 h-5 ${addedToDashboard ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* ── Gallery ────────────────────────────────────── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 lg:pt-8">
        <GallerySlider key={project.id} images={project.images} />
      </div>

      {/* ── Compact Project Header (always visible above section tabs) ── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-5">
        {/* Breadcrumb */}
        <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] mb-3">
          <Link href="/" className="hover:text-[var(--primary)]">Home</Link>
          <ChevronRight className="w-3 h-3" />
          <Link href="/explore" className="hover:text-[var(--primary)]">{project.city}</Link>
          <ChevronRight className="w-3 h-3" />
          <span className="text-[var(--text-primary)] truncate">{project.name}</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight mb-1"
              style={{ fontFamily: 'var(--font-display)' }}>
              {project.name}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="text-[var(--text-secondary)]">
                By{' '}
                <button
                  type="button"
                  onClick={() => handleTabClick('builder', { scrollToPanel: true })}
                  className="text-[var(--primary)] font-semibold hover:underline"
                >
                  {project.builderName}
                </button>
              </span>
              <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => handleTabClick('location', { scrollToPanel: true })}
                className="text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors inline-flex items-center gap-1"
              >
                <MapPin className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                <span>{project.location}, {project.city}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-col sm:items-end justify-between gap-2 shrink-0">
            <p className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}>
              {formatINR(minPrice)}
              {maxPrice > minPrice && ` - ${formatINR(maxPrice)}`}
              <span className="text-xs sm:text-sm font-normal text-[var(--text-muted)] ml-1.5">All inclusive</span>
            </p>
            <button
              type="button"
              onClick={() => handleTabClick('overview', { scrollToPanel: true })}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 text-left text-xs font-bold text-[var(--primary-strong)] hover:underline"
              aria-label="See how this project fits your brief"
            >
              <span>{fitSummary.hasBrief ? 'Check brief fit' : 'Set your brief to check fit'}</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* ── Above-the-Fold Personal Affordability Strip ── */}
        {targetFinanceUnit && (
          <div className="mt-4 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">Affordability for</span>
                {project.unitConfigs.length > 1 ? (
                  <div role="group" aria-label="Choose unit to check affordability" className="flex flex-wrap items-center gap-1.5">
                    {project.unitConfigs.map((u) => {
                      const active = u.id === targetFinanceUnit.id;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSelectedFinanceUnitId(u.id)}
                          className={`min-h-8 cursor-pointer rounded-[var(--radius-xs)] border px-2.5 py-1 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                              : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-primary)] hover:border-[var(--primary-strong)]'
                          }`}
                        >
                          {u.type} · <span className="font-mono">{formatINR(u.price)}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {targetFinanceUnit.type} · <span className="font-mono">{formatINR(targetFinanceUnit.price)}</span>
                  </span>
                )}
              </div>

              {financeReady && (
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <Link
                    href="/profile/preferences#finances"
                    className="font-semibold text-[var(--text-secondary)] hover:text-[var(--primary-strong)] hover:underline"
                  >
                    Edit finances
                  </Link>
                  <Link
                    href={`/loans/compare?price=${Math.round(targetFinanceUnit.price)}`}
                    className="font-semibold text-[var(--primary-strong)] hover:underline"
                  >
                    Compare bank offers
                  </Link>
                </div>
              )}
            </div>

            {aboveFoldPlan ? (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Verdict</p>
                  <span
                    className={`mt-1 inline-flex items-center rounded-[var(--radius-xs)] border px-2 py-0.5 text-xs font-semibold ${verdictCopy[aboveFoldPlan.verdict].cls}`}
                  >
                    {verdictCopy[aboveFoldPlan.verdict].label}
                  </span>
                </div>
                <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Estimated loan</p>
                  <p className="mt-1 font-mono text-sm font-bold text-[var(--text-primary)]">
                    {formatINR(aboveFoldPlan.eligibleLoan)}
                  </p>
                </div>
                <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Monthly EMI</p>
                  <p className="mt-1 font-mono text-sm font-bold text-[var(--text-primary)]">
                    {formatINR(aboveFoldPlan.emi)}<span className="font-sans text-[11px] font-normal text-[var(--text-muted)]">/mo</span>
                  </p>
                </div>
                <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">
                    {aboveFoldPlan.surplus < 0 && finance.savings > 0 ? 'Cash shortfall' : 'Cash needed'}
                  </p>
                  <p className="mt-1 font-mono text-sm font-bold text-[var(--text-primary)]">
                    {aboveFoldPlan.surplus < 0 && finance.savings > 0
                      ? formatINR(Math.abs(aboveFoldPlan.surplus))
                      : formatINR(Math.max(0, aboveFoldPlan.cashNeeded))}
                  </p>
                  {aboveFoldPlan.surplus < 0 && finance.savings > 0 && (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Total cash: <span className="font-mono">{formatINR(Math.max(0, aboveFoldPlan.cashNeeded))}</span>
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[var(--text-secondary)]">
                    See your estimated loan, monthly EMI, and upfront cash needed for {targetFinanceUnit.type}.
                  </p>
                  <button
                    type="button"
                    aria-expanded={affordFormOpen}
                    onClick={() => setAffordFormOpen((v) => !v)}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] transition-colors"
                  >
                    {affordFormOpen ? 'Hide finance form' : 'Check if you can afford this'}
                  </button>
                </div>
                {affordFormOpen && (
                  <div className="border-t border-[var(--border)] pt-4">
                    <FinanceProfileForm
                      finance={finance}
                      onChange={updateFinance}
                      showRent={project.constructionStatus !== 'ready_to_move'}
                      showAccountSync={!isGuest}
                      saveToAccount={saveToAccount}
                      onSaveToAccountChange={setSaveToAccount}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Sticky Horizontal Section Selector (5 Unified Tabs + Quick Jumps) ── */}
      <div className="sticky top-14 z-30 border-y border-[var(--border)] bg-[var(--surface)] lg:top-16">
        <div className="relative mx-auto flex max-w-6xl items-center px-4 sm:px-6">
          <button
            type="button"
            onClick={() => stepStickySection(-1)}
            disabled={!canStepStickyPrev}
            aria-label="Previous section"
            className="mr-2 hidden h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35 sm:flex"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <div
            ref={tabsRef}
            role="tablist"
            aria-label="Project sections"
            className="flex flex-1 items-center gap-1.5 overflow-x-auto scrollbar-hide py-2.5"
          >
            {visibleTabs.map((tab, idx) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              const isHighlighted = activeJumpSection === null && isActive;
              const isLocked = isGuest && GUEST_LIMITS.project.lockedTabs.includes(tab.id);
              return (
                <button
                  key={tab.id}
                  id={`tab-${tab.id}`}
                  role="tab"
                  type="button"
                  data-tab={tab.id}
                  aria-selected={isActive}
                  aria-controls={`tabpanel-${tab.id}`}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => handleTabClick(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={`relative inline-flex min-h-10 flex-shrink-0 cursor-pointer touch-manipulation select-none items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-xs)] border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 [-webkit-tap-highlight-color:transparent] ${
                    isHighlighted ? TAB_ACTIVE_CLASS : TAB_INACTIVE_CLASS
                  } ${isLocked && !isHighlighted ? 'opacity-75' : ''}`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>{tab.label}</span>
                  {isLocked && <Lock className="ml-0.5 h-3 w-3 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}

            {/* Quick jumps to the standalone Finance & RERA sections right below */}
            <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-[var(--border-strong)]" />
            <button
              type="button"
              data-tab="finance"
              aria-current={activeJumpSection === 'finance' ? 'location' : undefined}
              onClick={scrollToFinanceSection}
              className={`inline-flex min-h-10 shrink-0 cursor-pointer touch-manipulation select-none items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-xs)] border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 [-webkit-tap-highlight-color:transparent] ${
                activeJumpSection === 'finance' ? TAB_ACTIVE_CLASS : TAB_INACTIVE_CLASS
              }`}
            >
              <Landmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Loan &amp; EMI</span>
            </button>
            <button
              type="button"
              data-tab="rera"
              aria-current={activeJumpSection === 'rera' ? 'location' : undefined}
              onClick={scrollToReraSection}
              className={`inline-flex min-h-10 shrink-0 cursor-pointer touch-manipulation select-none items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-xs)] border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 [-webkit-tap-highlight-color:transparent] ${
                activeJumpSection === 'rera' ? TAB_ACTIVE_CLASS : TAB_INACTIVE_CLASS
              }`}
            >
              <QrCode className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>RERA Dossier</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => stepStickySection(1)}
            disabled={!canStepStickyNext}
            aria-label="Next section"
            className="ml-2 hidden h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35 sm:flex"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* ── Main content: horizontal single-section panel + sidebar ── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-8 lg:pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-10 items-start">

          {/* ── LEFT: Active horizontal section panel ──── */}
          <div className="lg:col-span-2 min-w-0" ref={panelRef} style={{ overflowAnchor: 'none' }}>
            {(() => {
              const activeIndex = Math.max(0, visibleTabs.findIndex((t) => t.id === activeTab));
              const resolvedTabId = visibleTabs[activeIndex]?.id ?? 'overview';
              const prevTab = activeIndex > 0 ? visibleTabs[activeIndex - 1] : null;
              const nextTab = activeIndex < visibleTabs.length - 1 ? visibleTabs[activeIndex + 1] : null;

              const renderSectionContent = (tabId: ProjectTabId) => {
                switch (tabId) {
                  case 'overview':
                    return (
                      <div id="section-overview" className="space-y-8">
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                            <h2 className="text-lg font-bold text-[var(--text-primary)]"
                              style={{ fontFamily: 'var(--font-display)' }}>
                              {project.name} Overview
                            </h2>
                            {project.brochureUrl && (
                              <a href={project.brochureUrl} target="_blank" rel="noopener noreferrer"
                                className="inline-flex min-h-10 items-center gap-2 px-4 py-2 bg-[var(--primary-light)]
                                  text-[var(--primary-strong)] text-xs font-bold rounded-[var(--radius-xs)]
                                  hover:bg-[var(--primary-strong)] hover:text-white transition-colors">
                                <Download className="w-3.5 h-3.5" aria-hidden="true" /> Brochure
                              </a>
                            )}
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            {[
                              { icon: Home, label: 'Land Parcel', value: project.landParcelAcres ? `${project.landParcelAcres} acres` : 'N/A' },
                              { icon: Building2, label: 'Towers', value: project.totalTowers ? String(project.totalTowers) : 'N/A' },
                              { icon: Layers, label: 'Floors', value: project.floorsPerTower || 'N/A' },
                              { icon: Home, label: 'Config', value: configSummary || 'N/A' },
                              { icon: Home, label: 'Carpet Area', value: areaMin ? `${areaMin}-${areaMax} sqft` : 'N/A' },
                              { icon: ShieldCheck, label: 'RERA Status', value: formatReraStatus(project.reraStatus) },
                              { icon: CalendarDays, label: 'Possession', value: constructionLabel(project.constructionStatus, project.constructionPercent) },
                              { icon: CalendarDays, label: 'Target Possession', value: project.possessionDate ? new Date(project.possessionDate).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : 'N/A' },
                              { icon: CalendarDays, label: 'RERA Possession', value: project.reraPossessionDate ? new Date(project.reraPossessionDate).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : 'N/A' },
                              { icon: ShieldCheck, label: 'Litigation', value: project.litigation ? 'Yes' : 'No' },
                            ].map(item => (
                              <div
                                key={item.label}
                                className="space-y-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-3"
                              >
                                <p className="text-xs font-medium text-[var(--text-muted)]">{item.label}</p>
                                <p className="text-sm font-semibold leading-tight text-[var(--text-primary)]">{item.value}</p>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Brief Fit Checks & Compliance Warnings */}
                        <div id="section-why-fits" className="pt-6 border-t border-[var(--border)]">
                          <div className="mb-4 flex items-center justify-between gap-3">
                            <h3 className="text-base font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                              {fitSummary.hasBrief ? 'How this fits your brief' : 'Brief fit & MahaRERA checks'}
                            </h3>
                          </div>
                          <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
                            <MatchBreakdown fitSummary={fitSummary} />
                          </div>
                        </div>

                        {/* Unified Honest Pros & Cons section */}
                        {((project.pros && project.pros.length > 0) || (project.cons && project.cons.length > 0)) && (
                          <div id="section-pros-cons" className="pt-6 border-t border-[var(--border)]">
                            <h3 className="text-base font-bold text-[var(--text-primary)] mb-4" style={{ fontFamily: 'var(--font-display)' }}>
                              Honest Pros &amp; Trade-offs
                            </h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              {project.pros && project.pros.length > 0 && (
                                <div className="bg-[var(--success-light)] border border-[var(--success)]/20 rounded-[var(--radius)] p-4 sm:p-5">
                                  <div className="flex items-center gap-2 mb-3">
                                    <CheckCircle2 className="w-4 h-4 text-[var(--success)]" aria-hidden="true" />
                                    <h4 className="text-sm font-bold text-[var(--success)]">Pros</h4>
                                  </div>
                                  <ul className="space-y-2">
                                    {project.pros.map((pro, i) => (
                                      <li key={i} className="flex items-start gap-2">
                                        <CheckCircle2 className="w-4 h-4 text-[var(--success)] flex-shrink-0 mt-0.5" aria-hidden="true" />
                                        <span className="text-sm text-[var(--text-secondary)] leading-snug">{pro}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              {project.cons && project.cons.length > 0 && (
                                <div className="bg-[var(--danger-light)] border border-[var(--danger)]/20 rounded-[var(--radius)] p-4 sm:p-5">
                                  <div className="flex items-center gap-2 mb-3">
                                    <XCircle className="w-4 h-4 text-[var(--danger)]" aria-hidden="true" />
                                    <h4 className="text-sm font-bold text-[var(--danger)]">Trade-offs</h4>
                                  </div>
                                  <ul className="space-y-2">
                                    {project.cons.map((con, i) => (
                                      <li key={i} className="flex items-start gap-2">
                                        <XCircle className="w-4 h-4 text-[var(--danger)] flex-shrink-0 mt-0.5" aria-hidden="true" />
                                        <span className="text-sm text-[var(--text-secondary)] leading-snug">{con}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );

                  case 'location':
                    return (
                      <div id="section-location">
                        <h2 className="text-lg font-bold text-[var(--text-primary)] mb-4"
                          style={{ fontFamily: 'var(--font-display)' }}>
                          {project.name} Location
                        </h2>
                        <LocationSection
                          lat={project.lat}
                          lng={project.lng}
                          projectName={project.name}
                          priceLabel={formatINR(minPrice)}
                          location={project.location}
                          city={project.city}
                          nearbyLocations={project.nearbyLocations}
                        />
                      </div>
                    );

                  case 'floor-plans':
                    return (
                      <div id="section-floor-plans" className="space-y-8">
                        <div>
                          <h2 className="text-lg font-bold text-[var(--text-primary)] mb-5"
                            style={{ fontFamily: 'var(--font-display)' }}>
                            Master &amp; Floor Plans
                          </h2>
                          {/* Master Plan sub-section */}
                          <div className="mb-6">
                            <h3 className="mb-3 text-xs font-semibold text-[var(--text-secondary)]">Master plan</h3>
                            {project.masterPlanImages && project.masterPlanImages.length > 0 ? (
                              <PlanImageGallery images={project.masterPlanImages} label="Master Plan" />
                            ) : (
                              <div className="flex h-28 flex-col items-center justify-center gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--background)] text-[var(--text-muted)]">
                                <Layers className="h-5 w-5" aria-hidden="true" />
                                <p className="text-xs font-semibold">Master plan to be announced</p>
                              </div>
                            )}
                          </div>

                          {/* Floor Plans sub-section */}
                          <div>
                            <h3 className="mb-3 text-xs font-semibold text-[var(--text-secondary)]">Floor plans</h3>
                            {(() => {
                              const projectFloorPlans = project.floorPlanImages || [];
                              if (!projectFloorPlans.length) {
                                return (
                                  <div className="flex h-28 flex-col items-center justify-center gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--background)] text-[var(--text-muted)]">
                                    <Home className="h-5 w-5" aria-hidden="true" />
                                    <p className="text-xs font-semibold">Floor plans to be announced</p>
                                  </div>
                                );
                              }
                              return <PlanImageGallery images={projectFloorPlans} label="Floor Plan" />;
                            })()}
                          </div>
                        </div>

                        {/* Unified Amenities inside Plans & Amenities */}
                        {Boolean(project.internalAmenities?.length || project.externalAmenities?.length || project.amenities?.length) && (
                          <div id="section-amenities" className="pt-6 border-t border-[var(--border)]">
                            <h3 className="text-base font-bold text-[var(--text-primary)] mb-4" style={{ fontFamily: 'var(--font-display)' }}>
                              {project.name} Amenities
                            </h3>
                            <AmenityGrid
                              internalAmenities={project.internalAmenities}
                              externalAmenities={project.externalAmenities}
                              amenities={project.amenities}
                            />
                          </div>
                        )}
                      </div>
                    );

                  case 'pricing':
                    return (
                      <div id="section-pricing">
                        <h2 className="text-lg font-bold text-[var(--text-primary)] mb-5"
                          style={{ fontFamily: 'var(--font-display)' }}>
                          Pricing & Unit Plans
                        </h2>
                        {benchmark && <div className="mb-5"><BenchmarkBadge benchmark={benchmark} /></div>}
                        <GuestGate
                          isGuest={isGuest && GUEST_LIMITS.project.lockedTabs.includes('pricing')}
                          label="Sign up to see detailed pricing & unit plans"
                          blur={true}
                        >
                          {(() => {
                            const typeGroups = pricingTypeGroups;
                            const activeUnits = typeGroups.find(([key]) => key === activePricingType)?.[1]
                              || typeGroups[0]?.[1] || [];

                            return (
                              <div className="space-y-4">
                                {/* BHK type tabs */}
                                {typeGroups.length > 1 && (
                                  <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
                                    {typeGroups.map(([base]) => (
                                      <button
                                        key={base}
                                        type="button"
                                        onClick={() => setActivePricingType(base)}
                                        className={`min-h-9 flex-shrink-0 cursor-pointer rounded-[var(--radius-xs)] border px-3.5 py-1.5 font-mono text-xs font-semibold transition-colors duration-150 ${activePricingType === base
                                          ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                                          : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                                        }`}
                                      >
                                        {base}
                                      </button>
                                    ))}
                                  </div>
                                )}

                                {/* Table */}
                                <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)]">
                                  <table className="w-full text-sm">
                                    <thead>
                                      <tr className="bg-[var(--surface-raised)] border-b border-[var(--border)]">
                                        {['Carpet Area', 'All Inc. Price', 'Min Downpayment', 'Parking', 'Unit Plan'].map(h => (
                                          <th key={h} className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold text-[var(--text-secondary)]">
                                            {h}
                                          </th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--border)]">
                                      {activeUnits.map(unit => {
                                        const downpayment = Math.round(unit.price * 0.15);
                                        return (
                                          <tr key={unit.id} className="hover:bg-[var(--surface-raised)]/50 transition-colors align-top">
                                            {/* Carpet Area */}
                                            <td className="px-4 py-3 font-bold text-[var(--text-primary)] whitespace-nowrap">
                                              {unit.area} sqft
                                            </td>
                                            {/* All Inc. Price */}
                                            <td className="px-4 py-3 font-bold text-[var(--primary)] whitespace-nowrap">
                                              {formatINR(unit.price)}
                                              {unit.priceIsPlus && <span className="text-[var(--text-muted)] font-normal"> +</span>}
                                            </td>
                                            {/* Min Downpayment */}
                                            <td className="px-4 py-3 whitespace-nowrap">
                                              <span className="text-[var(--text-secondary)] font-medium">{formatINR(downpayment)}</span>
                                            </td>
                                            {/* Parking */}
                                            <td className="px-4 py-3 text-[var(--text-secondary)] whitespace-nowrap">
                                              {unit.parking != null ? (
                                                <span className="flex items-center gap-1.5 text-sm font-medium">
                                                  <Car className="h-4 w-4" aria-hidden="true" /> {unit.parking}
                                                </span>
                                              ) : (
                                                <span className="text-[var(--text-muted)] text-xs">—</span>
                                              )}
                                            </td>
                                            {/* Unit Plan thumbnail */}
                                            <td className="px-4 py-3">
                                              {unit.floorPlan ? (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setExpandedFloorPlan({ src: unit.floorPlan!, label: `${unit.type} · ${unit.area} sqft` });
                                                  }}
                                                  className="w-14 h-14 bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg
                                                    overflow-hidden group relative hover:border-[var(--primary)] transition-colors"
                                                >
                                                  <Image
                                                    src={unit.floorPlan}
                                                    alt="unit plan"
                                                    fill
                                                    sizes="56px"
                                                    className="object-contain p-1"
                                                  />
                                                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors
                                                    flex items-center justify-center">
                                                    <ZoomIn className="w-3 h-3 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                                                  </div>
                                                </button>
                                              ) : (
                                                <span className="text-[var(--text-muted)] text-xs">—</span>
                                              )}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                                  <span>Select any configuration in the Finance section below to check EMI, total cost, and bank offers.</span>
                                  <button
                                    type="button"
                                    onClick={scrollToFinanceSection}
                                    className="font-bold text-[var(--primary)] hover:underline"
                                  >
                                    Go to Finance section
                                  </button>
                                </div>
                              </div>
                            );
                          })()}
                        </GuestGate>
                      </div>
                    );

                  case 'builder':
                    return (
                      <div id="section-builder" className="space-y-6">
                        {/* Unified Legal / Litigation Check */}
                        <div id="section-legal">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <h2 className="text-lg font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                              Legal &amp; Builder Track Record
                            </h2>
                            <button
                              type="button"
                              onClick={scrollToReraSection}
                              className="text-xs font-semibold text-[var(--primary-strong)] hover:underline"
                            >
                              Open full MahaRERA dossier below
                            </button>
                          </div>
                          <div className={`flex items-start gap-4 p-4 rounded-[var(--radius-sm)] border ${!project.litigation
                            ? 'bg-[var(--success-light)] border-[var(--success)]/20'
                            : 'bg-[var(--danger-light)] border-[var(--danger)]/20'
                            }`}>
                            {!project.litigation
                              ? <CheckCircle2 className="w-5 h-5 text-[var(--success)] flex-shrink-0 mt-0.5" aria-hidden="true" />
                              : <XCircle className="w-5 h-5 text-[var(--danger)] flex-shrink-0 mt-0.5" aria-hidden="true" />
                            }
                            <div>
                              <p className={`font-bold text-sm ${!project.litigation ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}>
                                {!project.litigation ? 'No Litigation Reported' : 'Litigation Exists — Review Carefully'}
                              </p>
                              <p className="text-sm text-[var(--text-secondary)] mt-1">
                                {project.litigation
                                  ? (project.litigationDetails || 'This project has pending litigation. Verify with a legal expert before purchase.')
                                  : 'There is no pending litigation on this project at the time of last verification.'}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="p-5 bg-[var(--surface-raised)] border border-[var(--border)] rounded-[var(--radius)]">
                            <div className="flex items-center gap-4 mb-4">
                              {project.builderLogo && (
                                <Image
                                  src={project.builderLogo}
                                  alt={project.builderName}
                                  width={64}
                                  height={64}
                                  sizes="64px"
                                  className="w-16 h-16 object-contain rounded-lg border border-[var(--border)] bg-white p-1"
                                />
                              )}
                              <div>
                                <p className="font-bold text-[var(--text-primary)] text-lg">{project.builderName}</p>
                                <div className="flex flex-wrap gap-3 mt-1">
                                  {project.builderYearsExperience != null && (
                                    <p className="text-xs text-[var(--text-muted)]">
                                      {project.builderYearsExperience}+ years experience
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>

                            {project.builderDescription && (
                              <div
                                className="prose prose-sm max-w-none text-sm text-[var(--text-secondary)] mb-4
                                  [&_h1]:text-base [&_h1]:font-bold [&_h1]:text-[var(--text-primary)]
                                  [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-[var(--text-primary)]
                                  [&_h3]:text-sm [&_h3]:font-bold [&_h3]:text-[var(--text-primary)]
                                  [&_p]:leading-relaxed [&_a]:text-[var(--primary)] [&_a]:underline
                                  [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4
                                  [&_li]:leading-relaxed"
                                dangerouslySetInnerHTML={{ __html: project.builderDescription }}
                              />
                            )}

                            {project.builderTopProjects && project.builderTopProjects.length > 0 && (
                              <div>
                                <p className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
                                  Notable projects
                                </p>
                                <ul className="list-disc space-y-1 pl-4">
                                  {project.builderTopProjects.slice(0, 5).map((p, i) => (
                                    <li key={i} className="text-sm text-[var(--text-secondary)]">
                                      {p.name}, {p.location}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                      </div>
                    );
                }
              };

              return (
                <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-lg)] shadow-[var(--shadow-sm)] overflow-hidden">
                  <div className="p-5 sm:p-6 min-h-[260px]">
                    {visibleTabs.map((tab) => {
                      const isActive = tab.id === resolvedTabId;
                      // Keep visited lightweight panels mounted (toggled via hidden) so switching
                      // between Overview, Pricing, and Plans & Amenities is instantaneous with zero
                      // height-collapse blank frame or image re-decode flicker on mobile.
                      // Keep Location (MapLibre WebGL canvas) mounted only while active so it sizes cleanly.
                      const shouldRender =
                        tab.id === 'location'
                          ? isActive
                          : isActive || visitedTabs.includes(tab.id);
                      if (!shouldRender) return null;
                      return (
                        <div
                          key={tab.id}
                          role="tabpanel"
                          id={`tabpanel-${tab.id}`}
                          aria-labelledby={`tab-${tab.id}`}
                          hidden={!isActive}
                          className={isActive ? 'block' : 'hidden'}
                        >
                          {renderSectionContent(tab.id)}
                        </div>
                      );
                    })}
                  </div>

                  {/* Horizontal Prev / Next section bar */}
                  <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3 border-t border-[var(--border)] bg-[var(--surface-raised)]/60">
                    {prevTab ? (
                      <button
                        type="button"
                        onClick={() => handleTabClick(prevTab.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-xs)] text-xs font-bold
                          text-[var(--text-secondary)] hover:text-[var(--primary)] hover:bg-white border border-transparent
                          hover:border-[var(--border)] transition-colors min-w-0"
                      >
                        <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{prevTab.label}</span>
                      </button>
                    ) : (
                      <span className="w-16" />
                    )}

                    <span className="shrink-0 font-mono text-xs font-semibold text-[var(--text-muted)]">
                      {activeIndex + 1} / {visibleTabs.length}
                    </span>

                    {nextTab ? (
                      <button
                        type="button"
                        onClick={() => handleTabClick(nextTab.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-xs)] text-xs font-bold
                          text-[var(--primary)] hover:bg-white border border-transparent
                          hover:border-[var(--primary)]/30 transition-colors min-w-0"
                      >
                        <span className="truncate">{nextTab.label}</span>
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    ) : (
                      <span className="w-16" />
                    )}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* ── RIGHT: sticky CTA panel — desktop only ── */}
          <div className="hidden lg:block lg:col-span-1">
            <div className="lg:sticky lg:top-32 space-y-4">

              {/* Price + CTA */}
              <div className="rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-[var(--shadow)]">
                <div className="mb-4">
                  <p className="mb-1 text-xs font-medium text-[var(--text-muted)]">
                    Starting price
                  </p>
                  <p
                    className="text-2xl font-bold text-[var(--text-primary)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {formatINR(minPrice)}
                  </p>
                  {maxPrice > minPrice && (
                    <p className="text-xs text-[var(--text-muted)]">up to {formatINR(maxPrice)}</p>
                  )}
                </div>

                <div className="mb-4 flex items-center gap-2 rounded-[var(--radius-xs)] border border-[var(--success)]/25 bg-[var(--success-light)] p-3">
                  <ShieldCheck className="h-4 w-4 flex-shrink-0 text-[var(--success)]" aria-hidden="true" />
                  <p className="text-xs font-semibold text-[var(--success)]">
                    Zero brokerage, direct builder pricing
                  </p>
                </div>

                <ConsultationCTA project={project} variant="primary" triggerSource="project_detail_sidebar" />

                {/* Ask AI button */}
                <button
                  type="button"
                  onClick={handleOpenAI}
                  className="mt-3 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
                >
                  <MessageSquareText className="h-4 w-4" aria-hidden="true" />
                  Ask AI about this project
                  {isGuest && GUEST_LIMITS.project.aiLocked && <Lock className="ml-1 h-3.5 w-3.5" aria-hidden="true" />}
                </button>
              </div>

              {/* Quick facts */}
              <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
                <p className="mb-3 text-xs font-semibold text-[var(--text-secondary)]">
                  Quick facts
                </p>
                <div className="space-y-2">
                  {[
                    { label: 'Config', value: configSummary },
                    { label: 'Possession', value: possessionLabel(project.possessionDate) },
                    {
                      label: 'RERA Status',
                      value: formatReraStatus(project.reraStatus)
                    },
                    {
                      label: 'Litigation',
                      value: project.litigation ? (
                        <span className="inline-flex items-center gap-1">
                          <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" /> Yes
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" /> No
                        </span>
                      )
                    },
                  ].map(f => (
                    <div key={f.label} className="flex items-center justify-between">
                      <span className="text-xs text-[var(--text-muted)]">{f.label}</span>
                      <span className="text-xs font-bold text-[var(--text-primary)]">{f.value}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Share + Shortlist + Compare */}
              <div className="space-y-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleAddToDashboard();
                    }}
                    aria-pressed={addedToDashboard}
                    className={`flex-1 min-h-11 flex items-center justify-center gap-2 py-2.5 border rounded-[var(--radius-xs)] text-sm font-semibold transition-colors ${addedToDashboard
                      ? 'bg-[var(--primary-light)] border-[var(--primary-strong)]/40 text-[var(--primary-strong)]'
                      : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] [@media(hover:hover)]:hover:border-[var(--primary-strong)] [@media(hover:hover)]:hover:text-[var(--primary-strong)]'
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${addedToDashboard ? 'fill-current' : ''}`} aria-hidden="true" />
                    <span>{addedToDashboard ? 'Shortlisted' : 'Shortlist'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleCompare}
                    aria-pressed={isComparing}
                    className={`flex-1 min-h-11 flex items-center justify-center gap-2 py-2.5 border rounded-[var(--radius-xs)] text-sm font-semibold transition-colors ${isComparing
                      ? 'bg-[var(--primary-light)] border-[var(--primary-strong)]/40 text-[var(--primary-strong)]'
                      : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]'
                    }`}
                  >
                    <Scale className="w-4 h-4" aria-hidden="true" />
                    <span>{isComparing ? 'In compare' : 'Compare'}</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleShare}
                  className="w-full min-h-10 flex items-center justify-center gap-2 py-2 border border-[var(--border)] rounded-[var(--radius-xs)] text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" aria-hidden="true" /> Share project link
                </button>
              </div>

            </div>
          </div>

        </div>
      </div>

      {/* ── Standalone Home Loan & Finance Section (below Project Details) ── */}
      <section
        id="section-finance"
        ref={financeSectionRef}
        aria-labelledby="project-finance-heading"
        className="mx-auto max-w-6xl scroll-mt-36 px-4 pb-8 sm:px-6"
      >
        <div className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]">
          <div className="border-b border-[var(--border)] bg-[var(--background)] px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <Landmark className="mt-1 h-4 w-4 shrink-0 text-[var(--primary-strong)]" aria-hidden="true" />
                <div>
                  <h2
                    id="project-finance-heading"
                    className="text-lg font-bold text-[var(--text-primary)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Home Loan &amp; Finance
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Select any configuration of {project.name} to check EMI, total cost, eligibility &amp; top bank offers
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={scrollToReraSection}
                  className="cursor-pointer text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--primary-strong)] hover:underline"
                >
                  Jump to RERA Dossier
                </button>
                <Link
                  href={`/loans?price=${Math.round(targetFinanceUnit?.price ?? minPrice)}`}
                  className="text-xs font-semibold text-[var(--primary-strong)] hover:underline"
                >
                  Compare all banks on Loans hub
                </Link>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <LazySection forceMount={forceMountFinance} minHeightClassName="min-h-[320px]">
              <GuestGate isGuest={isGuest && GUEST_LIMITS.project.emiLocked} label="Sign up to see your personal finance plan" blur={true}>
                <FinanceTab
                  project={project}
                  selectedUnitId={targetFinanceUnit?.id}
                  onSelectUnitId={setSelectedFinanceUnitId}
                />
              </GuestGate>
            </LazySection>
          </div>
        </div>
      </section>

      {/* ── Standalone RERA Dossier & Compliance Section (below Home Loan & Finance) ── */}
      <section
        id="section-rera"
        ref={reraSectionRef}
        aria-labelledby="project-rera-heading"
        className="mx-auto max-w-6xl scroll-mt-36 px-4 pb-24 sm:px-6 lg:pb-12"
      >
        <div className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]">
          <div className="border-b border-[var(--border)] bg-[var(--background)] px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <QrCode className="mt-1 h-4 w-4 shrink-0 text-[var(--primary-strong)]" aria-hidden="true" />
                <div>
                  <h2
                    id="project-rera-heading"
                    className="text-lg font-bold text-[var(--text-primary)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    RERA Registration &amp; Statutory Dossier
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Weekly-synced MahaRERA registration QR, construction progress, sales ledger, escrow bank, documents &amp; complaints for {project.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={scrollToFinanceSection}
                className="cursor-pointer text-xs font-semibold text-[var(--primary-strong)] hover:underline"
              >
                Back to Home Loan &amp; Finance
              </button>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <LazySection forceMount={forceMountRera} rootMargin="900px 0px" minHeightClassName="min-h-[480px]" fallback={
                <div className="space-y-5" aria-busy="true" aria-label="Loading MahaRERA dossier">
                  <div className="h-12 w-full shimmer rounded-[var(--radius-sm)]" />
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <div key={i} className={`h-20 shimmer rounded-[var(--radius-sm)] ${i === 4 ? 'col-span-2 sm:col-span-1' : ''}`} />
                    ))}
                  </div>
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="h-44 shimmer rounded-[var(--radius-sm)]" />
                    <div className="h-44 shimmer rounded-[var(--radius-sm)]" />
                  </div>
                </div>
              }
            >
              <ReraSection project={project} key={project.id} initialDossiers={initialReraDossiers} onOpenFinance={scrollToFinanceSection} />
            </LazySection>
          </div>
        </div>
      </section>

      {/* ── Unified Mobile Sticky Action Bar (zero overlap with BottomNav/CompareBar; Talk to Advisor stays primary) ── */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] shadow-[var(--shadow-lg)]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsQualificationOpen(true)}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 text-sm font-semibold text-white shadow-[var(--shadow-primary)] transition-colors hover:bg-[var(--primary-hover)]"
          >
            <span>Talk to Advisor</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAI}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-strong)]"
          >
            <MessageSquareText className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
            <span>Ask AI</span>
          </button>
          <button
            type="button"
            onClick={handleToggleCompare}
            aria-pressed={isComparing}
            aria-label={isComparing ? `Remove ${project.name} from compare` : `Add ${project.name} to compare`}
            className={`flex min-h-11 items-center justify-center gap-1 rounded-[var(--radius-xs)] border px-3 text-xs font-semibold transition-colors ${
              isComparing
                ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)]'
            }`}
          >
            <Scale className="h-4 w-4" aria-hidden="true" />
            <span className="hidden xs:inline">{isComparing ? 'Added' : 'Compare'}</span>
          </button>
        </div>
      </div>

      {/* Unit plan lightbox — mounted instantly (no fade/scale) and composited
          on its own layer. Animating a fixed fullscreen layer while the body
          scroll lock changes is what caused the flicker on mobile. */}
      {expandedFloorPlan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${expandedFloorPlan.label} unit plan`}
          className="fixed inset-0 z-[200] flex items-center justify-center p-4"
          style={{
            transform: 'translateZ(0)',
            WebkitTransform: 'translateZ(0)',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            willChange: 'transform',
            overscrollBehavior: 'contain',
            touchAction: 'none',
          }}
        >
          <button
            type="button"
            aria-label="Close unit plan overlay"
            onClick={() => setExpandedFloorPlan(null)}
            className="fixed inset-0 cursor-default bg-black/90"
          />
          <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-[var(--radius)] bg-[var(--surface)]">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3">
              <p className="text-sm font-bold text-[var(--text-primary)]">{expandedFloorPlan.label}</p>
              <button
                type="button"
                onClick={() => setExpandedFloorPlan(null)}
                className="cursor-pointer rounded-[var(--radius-xs)] p-2 transition-colors hover:bg-[var(--surface-raised)]"
                aria-label="Close unit plan"
              >
                <X className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
              </button>
            </div>
            <div className="p-4 bg-[var(--surface-raised)]">
              <div className="relative w-full h-[70vh]">
                <Image
                  src={expandedFloorPlan.src}
                  alt={`${expandedFloorPlan.label} unit plan`}
                  fill
                  sizes="(max-width: 768px) 92vw, 896px"
                  loading="eager"
                  className="object-contain rounded-[var(--radius-xs)]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Modals ───────────────────────────────────── */}
      <LeadQualificationSheet
        isOpen={isQualificationOpen}
        onClose={() => setIsQualificationOpen(false)}
        project={project}
        unitConfig={selectedUnit}
      />
      <AskAIModal
        isOpen={isAIModalOpen}
        onClose={() => setIsAIModalOpen(false)}
        project={project}
      />
    </div>
  );
}
