'use client';

import { Suspense, useEffect, useState, useCallback, useRef, useMemo, useId } from 'react';
import Image from 'next/image';
import { Project } from '@/types/project';
import { formatINR } from '@/lib/finance-calculations';
import Skeleton from '@/components/ui/Skeleton';
import Button from '@/components/ui/Button';
import ProjectCard from '@/components/property/ProjectCard';
import PropertyFitBadge from '@/components/property/PropertyFitBadge';
import { useGuestMode } from '@/hooks/useGuestMode';
import { useFinanceProfile } from '@/hooks/useFinanceProfile';
import { GUEST_LIMITS, MAX_COMPARE_PROJECTS } from '@/lib/guest-config';
import { AUTH_SIGNUP_HREF } from '@/lib/auth-links';
import GuestGate from '@/components/ui/GuestGate';
import { TIER_FAIR } from '@/lib/match-score';
import { scoreProjectCatalog } from '@/lib/property-score';
import { displayCity, sameCity } from '@/lib/cities';
import { compareBy, minUnitPrice, medianPricePerSqft, possessionTime } from '@/lib/project-metrics';
import {
  Search, SlidersHorizontal, X, LayoutGrid, List,
  Building2, MapPin, Star, Bookmark,
  ChevronDown, ShieldCheck, Check,
  ArrowUpDown, Target, Lock, ArrowUp, ArrowDown, Heart, Ruler, CalendarClock, type LucideIcon
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { fadeIn, sheetSpring } from '@/lib/motion';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { addToCompare } from '@/lib/utils';
import { storage, STORAGE_KEYS } from '@/lib/storage';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useScrollHidden } from '@/hooks/useScrollHidden';
import { rankProjectsUnified, getDashboardIds, addToDashboard, removeFromDashboard } from '@/lib/dashboard-list';
import { useDashboardSelection } from '@/hooks/useDashboardSelection';
import { projectsCache } from '@/lib/projects-client-cache';
import { INTENT_EVENT } from '@/lib/cloud-sync';

type SortOption =
  | 'relevance' | 'price_asc' | 'price_desc'
  | 'ppsf_asc' | 'ppsf_desc' | 'possession_asc'
  | 'newest'; // key kept for old URLs; it means "latest possession"
type ViewMode = 'grid' | 'list';
const PROJECT_PAGE_SIZE = 12;

const SORT_OPTIONS: { value: SortOption; label: string; icon: LucideIcon }[] = [
  { value: 'relevance', label: 'Best Match', icon: Star },
  { value: 'price_asc', label: 'Price: Low → High', icon: ArrowUp },
  { value: 'price_desc', label: 'Price: High → Low', icon: ArrowDown },
  { value: 'ppsf_asc', label: 'Price per sq ft: Low → High', icon: Ruler },
  { value: 'ppsf_desc', label: 'Price per sq ft: High → Low', icon: Ruler },
  { value: 'possession_asc', label: 'Possession: Earliest first', icon: CalendarClock },
  { value: 'newest', label: 'Possession: Latest first', icon: CalendarClock },
];

const TYPE_LABELS: Record<string, string> = {
  apartment: 'Apartment', villa: 'Villa', plot: 'Plot',
};

const BUDGET_LABELS: Record<string, string> = {
  'under-50': 'Under ₹50L',
  '50-1cr': '₹50L–1Cr',
  '1cr-2cr': '₹1Cr–2Cr',
  '2cr-plus': '₹2Cr+',
};

const STATUS_LABELS: Record<string, string> = {
  pre_launch: 'Pre-Launch',
  new_launch: 'New Launch',
  under_construction: 'Under Construction',
  ready_to_move: 'Ready to Move',
};

function useDebouncedValue<T>(value: T, delayMs: number) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedValue(value), delayMs);
    return () => window.clearTimeout(timeout);
  }, [value, delayMs]);

  return debouncedValue;
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] py-1 pl-2.5 pr-1 text-xs font-semibold text-[var(--text-primary)]">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove filter: ${label}`}
        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </span>
  );
}

function ExplorePageContent({ initialProjects }: { initialProjects: Project[] }) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { isGuest: isGuestRaw, isChecking } = useGuestMode();
  const isGuest = !isChecking && isGuestRaw;
  const [projects, setProjects] = useState<Project[]>(initialProjects);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(initialProjects.length > 0 ? initialProjects[0] : null);

  // UI state
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 275);
  const [sortBy, setSortBy] = useState<SortOption>('relevance');
  const [showFilters, setShowFilters] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [typeFilter, setTypeFilter] = useState('all');
  const [budgetFilter, setBudgetFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [bhkFilter, setBhkFilter] = useState('');
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
  const [cityFilter, setCityFilter] = useState('');
  const [visibleCount, setVisibleCount] = useState(PROJECT_PAGE_SIZE);
  // Bug 3 fixed: riskFilter state removed — riskLabel deleted from Project type

  // Seed filters from the URL so searches survive refresh and can be shared.
  // (Read from window.location instead of useSearchParams: useSearchParams forces the whole
  // page to client-render, so the pre-rendered HTML would contain no projects.)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    if (q) setSearchQuery(q);

    const type = params.get('type');
    if (type && (type === 'all' || TYPE_LABELS[type])) setTypeFilter(type);

    const budget = params.get('budget');
    if (budget && (budget === 'all' || BUDGET_LABELS[budget])) setBudgetFilter(budget);

    const status = params.get('status');
    if (status && STATUS_LABELS[status]) setStatusFilter(status);

    const bhk = params.get('bhk');
    if (bhk && ['1', '2', '3', '4'].includes(bhk)) setBhkFilter(bhk);

    const sort = params.get('sort');
    if (sort && SORT_OPTIONS.some(o => o.value === sort)) setSortBy(sort as SortOption);

    const city = params.get('city');
    if (city) setCityFilter(city);
  }, []);

  // City list comes from the locations table (never hardcoded here).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/locations/cities');
        const data = await res.json();
        if (cancelled) return;
        const list = Array.isArray(data.cities) ? data.cities : [];
        setCities(list.map((c: { id: string; name: string }) => ({ id: c.id, name: c.name })));
      } catch {
        // No city picker is better than a wrong one.
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Mirror filter changes back into the URL. The first run is skipped so the
  // seed effect above can apply its state before we rewrite the query string.
  const urlSyncReady = useRef(false);
  useEffect(() => {
    if (!urlSyncReady.current) {
      urlSyncReady.current = true;
      return;
    }

    const params = new URLSearchParams();
    const q = debouncedSearchQuery.trim();
    if (q) params.set('q', q);
    if (typeFilter !== 'all') params.set('type', typeFilter);
    if (budgetFilter !== 'all') params.set('budget', budgetFilter);
    if (statusFilter) params.set('status', statusFilter);
    if (bhkFilter) params.set('bhk', bhkFilter);
    if (cityFilter) params.set('city', cityFilter);
    if (sortBy !== 'relevance') params.set('sort', sortBy);

    const query = params.toString();
    const next = query ? `${window.location.pathname}?${query}` : window.location.pathname;
    const current = `${window.location.pathname}${window.location.search}`;
    if (next !== current) {
      router.replace(next, { scroll: false });
    }
  }, [router, debouncedSearchQuery, typeFilter, budgetFilter, statusFilter, bhkFilter, cityFilter, sortBy]);

  // Share the server-rendered list with Dashboard / Compare so they open instantly
  useEffect(() => {
    if (initialProjects.length > 0) projectsCache.set(initialProjects);
  }, [initialProjects]);

  // All localStorage state — loaded in useEffect only
  // Shared with /dashboard — curated + rejected ids stay in sync across pages and tabs
  const { curatedIds, rejectedIds } = useDashboardSelection();
  const { finance, ready: financeReady } = useFinanceProfile();
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [userIntent, setUserIntent] = useState<any>(null);
  const [hasPreferences, setHasPreferences] = useState(false);
  const [prefsReady, setPrefsReady] = useState(false);
  const [showAllProjects, setShowAllProjects] = useState(false);

  // Adaptive 3-pillar scores — computed for ALL users (Brief + Finance + MahaRERA)
  const { scoreMap, breakdownMap } = useMemo(
    () =>
      scoreProjectCatalog(projects, {
        intent: userIntent,
        finance: financeReady ? finance : null,
      }),
    [projects, userIntent, finance, financeReady]
  );

  // Exactly the list /dashboard renders: auto-matched Top N + manually added.
  // This is what decides whether a card shows "+" or "✓".
  const dashboard = useMemo(() => {
    const ranked = rankProjectsUnified(projects, {
      intent: userIntent,
      finance: financeReady ? finance : null,
      precomputed: breakdownMap,
    });
    return getDashboardIds(projects, ranked, curatedIds, rejectedIds);
  }, [projects, userIntent, finance, financeReady, breakdownMap, curatedIds, rejectedIds]);

  const isOnDashboard = useCallback(
    (id: string) => dashboard.idSet.has(id),
    [dashboard]
  );

  const sortRef = useRef<HTMLDivElement>(null);
  const sortButtonRef = useRef<HTMLButtonElement>(null);
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const sortItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const focusFirstSortItem = useRef(false);
  const [sortMenuPos, setSortMenuPos] = useState<{ top: number; right: number } | null>(null);
  const filterPanelId = useId();
  const isMobile = useMediaQuery('(max-width: 767px)');
  const barHidden = useScrollHidden(isMobile);
  // Never tuck the toolbar away while a menu belonging to it is open.
  const hideToolbar = barHidden && !showFilters && !sortOpen;

  // Escape closes the filter panel.
  useEffect(() => {
    if (!showFilters) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowFilters(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showFilters]);
  const sortMenuId = useId();

  const handleSortToggle = (event?: React.MouseEvent<HTMLButtonElement>) => {
    if (!sortOpen && sortButtonRef.current) {
      const rect = sortButtonRef.current.getBoundingClientRect();
      setSortMenuPos({ top: rect.bottom + 6, right: window.innerWidth - rect.right });
      // A keyboard-generated click has detail === 0; move focus into the menu.
      if (event && event.detail === 0) focusFirstSortItem.current = true;
    }
    setSortOpen(!sortOpen);
  };

  // Focus the first sort option when the menu was opened from the keyboard.
  useEffect(() => {
    if (sortOpen && focusFirstSortItem.current) {
      sortItemRefs.current[0]?.focus();
      focusFirstSortItem.current = false;
    }
  }, [sortOpen]);

  const handleSortMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = sortItemRefs.current.filter((item): item is HTMLButtonElement => item !== null);
    if (items.length === 0) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      setSortOpen(false);
      sortButtonRef.current?.focus();
      return;
    }

    if (event.key === 'Tab') {
      setSortOpen(false);
      return;
    }

    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex = currentIndex;

    if (event.key === 'ArrowDown') nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
    else if (event.key === 'ArrowUp') nextIndex = currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = items.length - 1;
    else return;

    event.preventDefault();
    items[nextIndex]?.focus();
  };

  // Load localStorage once on client
  useEffect(() => {
    const intent = storage.get<any>(STORAGE_KEYS.USER_INTENT, null);
    const saved = storage.get<string[]>(STORAGE_KEYS.SAVED_IDS, []);
    const compareItems = storage.get<Project[]>(STORAGE_KEYS.COMPARE_ITEMS, []);

    setUserIntent(intent);
    setSavedIds(saved);
    setCompareIds(compareItems.map(p => p.id));
    setHasPreferences(!!intent);
    setPrefsReady(true);
  }, []);

  // Preferences changed on another device (CloudSync) → re-score with the new ones
  useEffect(() => {
    const onIntent = () => {
      const next = storage.get<any>(STORAGE_KEYS.USER_INTENT, null);
      setUserIntent(next);
      setHasPreferences(!!next);
    };
    window.addEventListener(INTENT_EVENT, onIntent);
    return () => window.removeEventListener(INTENT_EVENT, onIntent);
  }, []);

  // Sync compareIds when CompareBar changes
  useEffect(() => {
    const handler = () => {
      const items = storage.get<Project[]>(STORAGE_KEYS.COMPARE_ITEMS, []);
      setCompareIds(items.map(p => p.id));
    };
    window.addEventListener('compareUpdated', handler);
    return () => window.removeEventListener('compareUpdated', handler);
  }, []);

  // Close sort dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        sortRef.current &&
        !sortRef.current.contains(target) &&
        !sortMenuRef.current?.contains(target)
      ) {
        setSortOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);



  const filtered = useMemo(() => {
    let result = [...projects];

    // City is a hard filter, like the scorer's city rule.
    if (cityFilter) {
      result = result.filter(p => sameCity(p.city, cityFilter));
    }

    // Search
    const normalizedSearchQuery = debouncedSearchQuery.trim().toLowerCase();
    if (normalizedSearchQuery) {
      result = result.filter(p =>
        p.name.toLowerCase().includes(normalizedSearchQuery) ||
        p.location.toLowerCase().includes(normalizedSearchQuery) ||
        (p.builderName || '').toLowerCase().includes(normalizedSearchQuery)
      );
    }

    // Bug 3 fixed: riskLabel removed from Project type and DB view — filter removed

    // Type filter
    if (typeFilter !== 'all') {
      result = result.filter(p => {
        const types = (p.unitConfigs || []).map(u => (u.type || '').toLowerCase());
        if (typeFilter === 'apartment') return types.some(t =>
          /^\d/.test(t) || t.includes('bhk') || t.includes('studio') || t.includes('rk')
        );
        if (typeFilter === 'villa') return types.some(t =>
          t.includes('villa') || t.includes('row house')
        );
        if (typeFilter === 'plot') return types.some(t => t.includes('plot'));
        return true;
      });
    }

    // Status filter
    if (statusFilter) {
      result = result.filter(p => p.constructionStatus === statusFilter);
    }

    // BHK filter
    if (bhkFilter) {
      result = result.filter(p =>
          p.unitConfigs.some(u => (u.type || '').toLowerCase().includes(bhkFilter.toLowerCase()))
        );
    }
    if (budgetFilter !== 'all') {
      const ranges: Record<string, [number, number]> = {
        'under-50': [0, 5000000],
        '50-1cr': [5000000, 10000000],
        '1cr-2cr': [10000000, 20000000],
        '2cr-plus': [20000000, Infinity],
      };
      const [min, max] = ranges[budgetFilter] || [0, Infinity];
      result = result.filter(p => {
        const prices = (p.unitConfigs || []).map(u => u.price).filter(Boolean);
        if (prices.length === 0) return true;
        const pMin = Math.min(...prices);
        return pMin >= min && pMin <= max;
      });
    }

    // Preference-based filtering (if user has intent and hasn't chosen "show all").
    // Browsing a city other than the one in the intent skips the score floor, because
    // every project there is legitimately "Different city" rather than a bad match.
    const browsingAnotherCity = Boolean(cityFilter) && Boolean(userIntent) && !sameCity(cityFilter, userIntent.city);

    // Score floor: hide poor matches unless the user chose "show all"
    if (!showAllProjects && userIntent && !browsingAnotherCity) {
      result = result.filter(p => (scoreMap.get(p.id) ?? 0) >= TIER_FAIR);
    }

    // Sorting. "Best Match" now works for ALL users (Brief + Finance + MahaRERA, or Universal Score for guests).
    switch (sortBy) {
      case 'relevance':
        result.sort((a, b) => {
          const sa = scoreMap.get(a.id) ?? 0;
          const sb = scoreMap.get(b.id) ?? 0;
          if (sb !== sa) return sb - sa;
          const ra = breakdownMap.get(a.id)?.pillars.maharera.score ?? 0;
          const rb = breakdownMap.get(b.id)?.pillars.maharera.score ?? 0;
          if (rb !== ra) return rb - ra;
          const fa = breakdownMap.get(a.id)?.pillars.financial.score ?? 0;
          const fb = breakdownMap.get(b.id)?.pillars.financial.score ?? 0;
          return fb - fa;
        });
        break;
      case 'price_asc':      result.sort(compareBy(minUnitPrice, 'asc')); break;
      case 'price_desc':     result.sort(compareBy(minUnitPrice, 'desc')); break;
      case 'ppsf_asc':       result.sort(compareBy(medianPricePerSqft, 'asc')); break;
      case 'ppsf_desc':      result.sort(compareBy(medianPricePerSqft, 'desc')); break;
      case 'possession_asc': result.sort(compareBy(possessionTime, 'asc')); break;
      case 'newest':         result.sort(compareBy(possessionTime, 'desc')); break;
    }

    return result;
  }, [projects, debouncedSearchQuery, sortBy, typeFilter, budgetFilter, statusFilter, bhkFilter, cityFilter,
    userIntent, showAllProjects, scoreMap, breakdownMap]);

  useEffect(() => {
    if (filtered.length > 0 && !filtered.some(p => p.id === selectedProject?.id)) {
      setSelectedProject(filtered[0]);
    }
  }, [filtered, selectedProject?.id]);

  useEffect(() => {
    setVisibleCount(PROJECT_PAGE_SIZE);
  }, [debouncedSearchQuery, sortBy, typeFilter, budgetFilter, statusFilter, bhkFilter, cityFilter, showAllProjects]);

  const toggleCurated = (id: string, e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    const isAuto = dashboard.autoIds.includes(id);
    if (isOnDashboard(id)) {
      removeFromDashboard(id, isAuto);
      toast('Removed from shortlist', {
        action: {
          label: 'Undo',
          onClick: () => addToDashboard(id),
        },
      });
    } else {
      addToDashboard(id);
      if (isGuest) {
        toast('Saved to your local shortlist', {
          action: { label: 'Sign up to sync', onClick: () => router.push(AUTH_SIGNUP_HREF) },
        });
      } else {
        toast('Saved to shortlist', { icon: <Bookmark className="h-4 w-4" aria-hidden="true" /> });
      }
    }
  };

  const toggleSaved = (id: string, e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    const next = savedIds.includes(id)
      ? savedIds.filter(i => i !== id)
      : [...savedIds, id];
    setSavedIds(next);
    storage.set(STORAGE_KEYS.SAVED_IDS, next);
    toast(
      next.includes(id) ? 'Saved' : 'Removed from saved',
      next.includes(id) ? { icon: <Heart className="h-4 w-4" aria-hidden="true" /> } : undefined
    );
  };

  const handleCompare = (project: Project, e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    addToCompare(project);
    const items = storage.get<Project[]>(STORAGE_KEYS.COMPARE_ITEMS, []);
    setCompareIds(items.map(p => p.id));
    toast(items.find(p => p.id === project.id) ? 'Added to compare' : 'Removed from compare');
  };

  const currentSort = SORT_OPTIONS.find(o => o.value === sortBy)!;
  const CurrentSortIcon = currentSort.icon;
  const activeFilterCount = [
    typeFilter !== 'all', budgetFilter !== 'all', !!statusFilter, !!bhkFilter, !!cityFilter
  ].filter(Boolean).length;

  const clearAllFilters = () => {
    setTypeFilter('all');
    setBudgetFilter('all');
    setStatusFilter('');
    setBhkFilter('');
    setCityFilter('');
  };

  const guestVisibleLimit = isGuest ? GUEST_LIMITS.explore.visibleCards : Infinity;
  const effectiveVisibleCount = Math.min(visibleCount, guestVisibleLimit);
  const visibleProjects = filtered.slice(0, effectiveVisibleCount);
  const hasMoreProjects = filtered.length > effectiveVisibleCount;
  const hasGuestLockedProjects = isGuest && filtered.length > guestVisibleLimit;
  const canLoadMoreProjects = hasMoreProjects && !hasGuestLockedProjects;
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!canLoadMoreProjects) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const node = loadMoreSentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((count) => Math.min(count + PROJECT_PAGE_SIZE, filtered.length));
        }
      },
      { rootMargin: '400px 0px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [canLoadMoreProjects, filtered.length, visibleCount]);

  // Replay the eased entrance whenever the result set changes. "Load more"
  // is intentionally excluded so appending cards does not re-animate the page.
  const resultsAnimationKey = [
    viewMode,
    debouncedSearchQuery,
    typeFilter,
    budgetFilter,
    statusFilter,
    bhkFilter,
    cityFilter,
    sortBy,
    showAllProjects ? 'all' : 'prefs',
  ].join('|');

  const filterPanel = (
    <div id={filterPanelId} className="flex min-h-0 flex-col">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 pb-3 pt-4 sm:px-6">
        <h2 className="text-base font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          Filter projects
        </h2>
        <button
          type="button"
          onClick={() => setShowFilters(false)}
          aria-label="Close filters"
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        <div className="space-y-4">
          {/* City */}
          <div role="group" aria-label="Filter by city" className="flex flex-wrap items-center gap-2">
            <span className="w-16 text-xs font-semibold text-[var(--text-muted)]">
              City
            </span>
            <button
              type="button"
              onClick={() => setCityFilter('')}
              aria-pressed={!cityFilter}
              className={`min-h-8 min-w-[56px] cursor-pointer rounded-[var(--radius-xs)] border px-3 py-1 text-center text-xs font-semibold transition-colors duration-150 ${!cityFilter
                ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
              }`}
            >
              All
            </button>
            {cities.map(c => (
              <button
                type="button"
                key={c.id}
                onClick={() => setCityFilter(c.name)}
                aria-pressed={Boolean(cityFilter) && sameCity(cityFilter, c.name)}
                className={`min-h-8 min-w-[68px] cursor-pointer rounded-[var(--radius-xs)] border px-3 py-1 text-center text-xs font-semibold transition-colors duration-150 ${cityFilter && sameCity(cityFilter, c.name)
                  ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                  : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
          {/* Type */}
          <div role="group" aria-label="Filter by property type" className="flex flex-wrap items-center gap-2">
            <span className="w-16 text-xs font-semibold text-[var(--text-muted)]">
              Type
            </span>
            {['all', 'apartment', 'villa', 'plot'].map(t => (
              <button
                type="button"
                key={t}
                onClick={() => setTypeFilter(t)}
                aria-pressed={typeFilter === t}
                className={`min-h-8 min-w-[68px] cursor-pointer rounded-[var(--radius-xs)] border px-3 py-1 text-center text-xs font-semibold capitalize transition-colors duration-150 ${typeFilter === t
                  ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                  : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t === 'all' ? 'All types' : t}
              </button>
            ))}
          </div>
          {/* Status */}
          <div role="group" aria-label="Filter by construction status" className="flex flex-wrap items-center gap-2">
            <span className="w-16 text-xs font-semibold text-[var(--text-muted)]">
              Status
            </span>
            {[
              { id: '', label: 'All' },
              { id: 'pre_launch', label: 'Pre-Launch' },
              { id: 'new_launch', label: 'New Launch' },
              { id: 'under_construction', label: 'Under Construction' },
              { id: 'ready_to_move', label: 'Ready to Move' },
            ].map(s => (
              <button
                type="button"
                key={s.id}
                onClick={() => setStatusFilter(s.id)}
                aria-pressed={statusFilter === s.id}
                className={`min-h-8 min-w-[72px] cursor-pointer rounded-[var(--radius-xs)] border px-3 py-1 text-center text-xs font-semibold transition-colors duration-150 ${statusFilter === s.id
                  ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                  : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          {/* BHK */}
          <div role="group" aria-label="Filter by BHK configuration" className="flex flex-wrap items-center gap-2">
            <span className="w-16 text-xs font-semibold text-[var(--text-muted)]">
              BHK
            </span>
            {[
              { id: '', label: 'All' },
              { id: '1', label: '1 BHK' },
              { id: '2', label: '2 BHK' },
              { id: '3', label: '3 BHK' },
              { id: '4', label: '4 BHK+' },
            ].map(b => (
              <button
                type="button"
                key={b.id}
                onClick={() => setBhkFilter(b.id)}
                aria-pressed={bhkFilter === b.id}
                className={`min-h-8 min-w-[56px] cursor-pointer rounded-[var(--radius-xs)] border px-3 py-1 text-center font-mono text-xs font-semibold transition-colors duration-150 ${bhkFilter === b.id
                  ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                  : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
          {/* Budget */}
          <div role="group" aria-label="Filter by budget" className="flex flex-wrap items-center gap-2">
            <span className="w-16 text-xs font-semibold text-[var(--text-muted)]">
              Budget
            </span>
            {[
              { id: 'all', label: 'All' },
              { id: 'under-50', label: 'Under ₹50L' },
              { id: '50-1cr', label: '₹50L–1Cr' },
              { id: '1cr-2cr', label: '₹1Cr–2Cr' },
              { id: '2cr-plus', label: '₹2Cr+' },
            ].map(b => (
              <button
                type="button"
                key={b.id}
                onClick={() => setBudgetFilter(b.id)}
                aria-pressed={budgetFilter === b.id}
                className={`min-h-8 min-w-[72px] cursor-pointer rounded-[var(--radius-xs)] border px-3 py-1 text-center font-mono text-xs font-semibold transition-colors duration-150 ${budgetFilter === b.id
                  ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                  : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6">
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="inline-flex min-h-10 cursor-pointer items-center text-sm font-semibold text-[var(--danger)] hover:underline"
          >
            Clear all
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowFilters(false)}
          className="ml-auto inline-flex min-h-10 cursor-pointer items-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#AE2E00]"
        >
          Show {filtered.length} project{filtered.length !== 1 ? 's' : ''}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--background)] pb-40">

      {/* Visual page header — visible on both mobile and desktop */}
      <div className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-6 sm:py-6">
          <div>
            <h1
              className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Explore projects{cityFilter ? ` in ${displayCity(cityFilter)}` : ''}
            </h1>
            <p className="mt-1 hidden max-w-3xl text-sm leading-relaxed text-[var(--text-secondary)] sm:block">
              Filter verified projects by budget, locality, BHK, and possession window. Each listing pairs Match % scoring with MahaRERA status and honest trade-offs.
            </p>
          </div>
          <Link
            href="/brief"
            className="inline-flex min-h-10 shrink-0 items-center justify-center self-start rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] sm:self-auto"
          >
            {hasPreferences ? 'Edit buyer brief' : 'Set 60s brief for Match %'}
          </Link>
        </div>
      </div>

      {/* Search + filter toolbar: ONE slim sticky row. z-40 sits above card content (z-10/z-20) and below the header (z-50).
          IMPORTANT: do NOT add `will-change-transform` or a permanent transform class here. A transformed
          ancestor becomes the containing block for `position: fixed` children (it would break the backdrop). */}
      <div
        className={`sticky top-16 z-40 border-b border-[var(--border)] bg-[var(--surface)] transition-transform duration-200 ease-out ${
          hideToolbar ? '-translate-y-full' : ''
        }`}
      >
        {/* Desktop only: transparent click-catcher so clicking outside closes the filter dropdown.
            Must come BEFORE the relative row so the row paints above it. */}
        {showFilters && !isMobile && (
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => setShowFilters(false)}
            className="fixed inset-0 cursor-default"
          />
        )}

        <div className="relative mx-auto max-w-6xl px-4 py-2.5 sm:px-6">

          {/* Row 1: search + controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" aria-hidden="true" />
              <input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search project, area, builder..."
                aria-label="Search projects by name, area or builder"
                className="w-full pl-9 pr-10 py-2.5 bg-[var(--surface-raised)]
                  border border-[var(--border)] rounded-[var(--radius-xs)] text-sm
                  text-[var(--text-primary)] placeholder:text-[var(--text-muted)]
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus:border-[var(--primary)]"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--border)] hover:text-[var(--text-primary)]">
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Filter toggle */}
            <button
              type="button"
              onClick={() => {
                if (isGuest && !GUEST_LIMITS.explore.filtersAllowed) {
                  toast('Create a free account to unlock filters', {
                    action: { label: 'Sign up free', onClick: () => router.push(AUTH_SIGNUP_HREF) }
                  });
                  return;
                }
                setShowFilters(!showFilters);
              }}
              aria-expanded={showFilters}
              aria-controls={filterPanelId}
              aria-haspopup="dialog"
              aria-label={activeFilterCount > 0 ? `Filter, ${activeFilterCount} active` : 'Filter'}
              className={`relative flex min-h-11 items-center gap-1.5 px-3 py-2.5 rounded-[var(--radius-xs)]
                border text-sm font-semibold transition-colors flex-shrink-0 ${showFilters || activeFilterCount > 0
                  ? 'border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                  : 'border-[var(--border-strong)] text-[var(--text-secondary)]'
                }`}>
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Filter</span>
              {isGuest && !GUEST_LIMITS.explore.filtersAllowed && <Lock className="w-3 h-3 text-[var(--text-muted)]" aria-hidden="true" />}
              {activeFilterCount > 0 && (
                <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] font-mono text-xs font-semibold text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {/* Custom sort dropdown */}
            <div ref={sortRef} className="relative flex-shrink-0">
              <button
                ref={sortButtonRef}
                onClick={handleSortToggle}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && sortOpen) {
                    event.preventDefault();
                    setSortOpen(false);
                    return;
                  }
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    if (!sortOpen) {
                      focusFirstSortItem.current = true;
                      handleSortToggle();
                    }
                  }
                }}
                aria-haspopup="menu"
                aria-expanded={sortOpen}
                aria-controls={sortOpen ? sortMenuId : undefined}
                aria-label={`Sort by ${currentSort.label}`}
                className={`flex min-h-10 cursor-pointer items-center gap-2 whitespace-nowrap rounded-[var(--radius-xs)] border bg-[var(--surface)] pl-3 pr-2.5 py-2 text-sm font-semibold transition-colors duration-150 ${sortOpen
                    ? 'border-[var(--primary-strong)] text-[var(--text-primary)]'
                    : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:border-[var(--text-primary)]'
                  }`}>
                <ArrowUpDown className="w-3.5 h-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                <span className="hidden sm:inline">{currentSort.label}</span>
                <span className="sm:hidden"><CurrentSortIcon className="h-4 w-4" aria-hidden="true" /></span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${sortOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>

              {typeof document !== 'undefined' && createPortal(
                <AnimatePresence>
                  {sortOpen && sortMenuPos && (
                    <motion.div
                      ref={sortMenuRef}
                      id={sortMenuId}
                      role="menu"
                      aria-label="Sort projects by"
                      onKeyDown={handleSortMenuKeyDown}
                      initial={reduceMotion ? false : { opacity: 0, y: -8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.96 }}
                      transition={reduceMotion ? { duration: 0 } : { duration: 0.12 }}
                      style={{ position: 'fixed', top: sortMenuPos.top, right: sortMenuPos.right }}
                      className="z-[999] w-52
                        bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius)]
                        shadow-[var(--shadow-lg)] overflow-hidden"
                    >
                      <div className="border-b border-[var(--border)] px-3 py-2">
                        <p className="text-xs font-semibold text-[var(--text-muted)]">
                          Sort projects
                        </p>
                      </div>
                      <div className="space-y-0.5 p-1.5">
                        {SORT_OPTIONS.map((opt, index) => {
                          const locked = isGuest && !GUEST_LIMITS.explore.sortAllowed && opt.value !== 'relevance';
                          const OptionIcon = opt.icon;
                          return (
                            <button
                              type="button"
                              key={opt.value}
                              ref={(node) => { sortItemRefs.current[index] = node; }}
                              role="menuitemradio"
                              aria-checked={sortBy === opt.value}
                              tabIndex={sortBy === opt.value ? 0 : -1}
                              onClick={() => {
                                if (locked) {
                                  toast('Sign up to sort by price or date', {
                                    action: { label: 'Sign up free', onClick: () => router.push(AUTH_SIGNUP_HREF) }
                                  });
                                  return;
                                }
                                setSortBy(opt.value);
                                setSortOpen(false);
                                sortButtonRef.current?.focus();
                              }}
                              className={`flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-[var(--radius-xs)] px-3 py-2 text-left text-sm font-medium transition-colors duration-150 ${sortBy === opt.value
                                ? 'bg-[var(--primary-light)] font-semibold text-[var(--primary-strong)]'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]'
                              } ${locked ? 'opacity-50' : ''}`}
                            >
                              <OptionIcon className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                              <span className="flex-1">{opt.label}</span>
                              {locked && (
                                <span className="ml-auto inline-flex items-center gap-1 text-xs font-bold text-[var(--text-muted)]">
                                  <Lock className="w-3 h-3" aria-hidden="true" />
                                  Sign up to unlock
                                </span>
                              )}
                              {sortBy === opt.value && !locked && <Check className="w-3.5 h-3.5 text-[var(--primary)]" aria-hidden="true" />}
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>,
                document.body
              )}
            </div>

            {/* View mode — desktop */}
            {(!isGuest || GUEST_LIMITS.explore.mapAllowed) && (
              <div role="group" aria-label="View mode" className="hidden sm:flex items-center bg-[var(--surface-raised)]
                rounded-[var(--radius-xs)] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  aria-pressed={viewMode === 'grid'}
                  className={`cursor-pointer rounded-[var(--radius-xs)] p-2 transition-colors duration-150 ${viewMode === 'grid'
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}>
                  <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  aria-pressed={viewMode === 'list'}
                  className={`cursor-pointer rounded-[var(--radius-xs)] p-2 transition-colors duration-150 ${viewMode === 'list'
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}>
                  <List className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* Desktop filter dropdown: overlays the cards, never pushes them down */}
          {showFilters && !isMobile && (
            <div
              role="dialog"
              aria-label="Filters"
              className="absolute left-4 right-4 top-full z-10 flex max-h-[70vh] flex-col overflow-hidden rounded-b-[var(--radius)] border border-t-0 border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-lg)] sm:left-6 sm:right-6"
            >
              {filterPanel}
            </div>
          )}
        </div>
      </div>

      {/* Non-sticky info block: scrolls away with the page */}
      <div className="mx-auto max-w-6xl space-y-3 px-4 pt-4 sm:px-6">
        {/* Preference banner */}
        {hasPreferences && !showAllProjects && (
          <div className="flex items-center gap-2 py-1.5">
            <Target className="h-3.5 w-3.5 text-[var(--primary-strong)]" aria-hidden="true" />
            <p className="text-xs font-semibold text-[var(--primary-strong)]">
              Showing projects matching your preferences
            </p>
            <button
              type="button"
              onClick={() => setShowAllProjects(true)}
              className="ml-1 inline-flex min-h-6 cursor-pointer items-center text-xs font-semibold text-[var(--text-primary)] underline underline-offset-4 hover:text-[var(--primary-strong)]"
            >
              Show all
            </button>
          </div>
        )}
        {showAllProjects && (
          <div className="flex items-center gap-2 py-1.5">
            <p className="text-xs font-semibold text-[var(--text-muted)]">
              Showing all projects
            </p>
            <button
              onClick={() => setShowAllProjects(false)}
              className="ml-1 inline-flex min-h-6 items-center text-xs font-bold text-[var(--primary-strong)] underline"
            >
              Apply my preferences
            </button>
          </div>
        )}

        {/* Guests have no saved city — ask, don't assume Pune. */}
          {!userIntent && !cityFilter && cities.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" aria-hidden="true" />
              <p id="choose-city-label" className="text-xs font-semibold text-[var(--text-secondary)]">
                Choose a city to narrow your matches
              </p>
              <div role="group" aria-labelledby="choose-city-label" className="flex flex-wrap gap-1.5">
                {cities.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCityFilter(c.name)}
                    className="min-h-8 cursor-pointer rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Result count */}
          <p role="status" aria-live="polite" aria-atomic="true" className="text-xs text-[var(--text-muted)] font-medium">
            {isLoading ? 'Loading...' : `${filtered.length} project${filtered.length !== 1 ? 's' : ''}`}
            {!showAllProjects && hasPreferences && !(cityFilter && userIntent && !sameCity(cityFilter, userIntent.city))
              ? ' matching your preferences'
              : ''}
          </p>

          {/* Active filters — removable chips */}
          {activeFilterCount > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {cityFilter && (
                <FilterChip label={`City: ${displayCity(cityFilter)}`} onRemove={() => setCityFilter('')} />
              )}
              {typeFilter !== 'all' && (
                <FilterChip label={`Type: ${TYPE_LABELS[typeFilter] ?? typeFilter}`} onRemove={() => setTypeFilter('all')} />
              )}
              {budgetFilter !== 'all' && (
                <FilterChip label={`Budget: ${BUDGET_LABELS[budgetFilter] ?? budgetFilter}`} onRemove={() => setBudgetFilter('all')} />
              )}
              {statusFilter && (
                <FilterChip label={`Status: ${STATUS_LABELS[statusFilter] ?? statusFilter}`} onRemove={() => setStatusFilter('')} />
              )}
              {bhkFilter && (
                <FilterChip label={`${bhkFilter}${bhkFilter === '4' ? ' BHK+' : ' BHK'}`} onRemove={() => setBhkFilter('')} />
              )}
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex min-h-6 items-center text-xs font-bold text-[var(--danger)] hover:underline"
              >
                Clear all
              </button>
            </div>
          )}
      </div>

      {/* Main content */}
      <div
        className={`max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-6 transition-opacity duration-200 ${
          prefsReady ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div key={resultsAnimationKey} className="animate-tab-in min-h-[55vh]">
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <Skeleton key={i} className="h-[360px] rounded-[var(--radius)]" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-32 text-center space-y-4">
            <Search className="w-12 h-12 text-[var(--text-muted)]" aria-hidden="true" />
            <h3 className="text-xl font-bold text-[var(--text-primary)]">No projects match these filters</h3>
            <p className="max-w-md text-sm text-[var(--text-secondary)]">
              {debouncedSearchQuery.trim() ? `Nothing matched “${debouncedSearchQuery.trim()}”. ` : ''}
              {activeFilterCount > 0
                ? 'Try removing a filter or widening your budget.'
                : 'Try a different search, or clear your filters to see everything.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                onClick={() => {
                  setSearchQuery(''); clearAllFilters();
                  setShowAllProjects(true);
                }}>
                Clear Filters
              </Button>
              {budgetFilter !== 'all' && (
                <Button
                  variant="secondary"
                  onClick={() => setBudgetFilter('all')}>
                  Widen Budget
                </Button>
              )}
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
            {visibleProjects.map((project, index) => (
              <div key={project.id} className="relative group">
                <ProjectCard
                  project={project}
                  index={index}
                  hideCuratedButton={true}
                  priority={index === 0}
                  matchScore={scoreMap.get(project.id)}
                  matchBreakdown={breakdownMap.get(project.id) ?? null}
                  isComparing={compareIds.includes(project.id)}
                  onCompare={() => {
                    const before = storage.get<Project[]>(STORAGE_KEYS.COMPARE_ITEMS, []);
                    const existed = before.some(p => p.id === project.id);
                    if (!existed && before.length >= MAX_COMPARE_PROJECTS) {
                      toast.error(`You can compare up to ${MAX_COMPARE_PROJECTS} projects`);
                      return;
                    }
                    addToCompare(project);
                    const items = storage.get<Project[]>(STORAGE_KEYS.COMPARE_ITEMS, []);
                    setCompareIds(items.map(p => p.id));
                    toast(items.find(p => p.id === project.id) ? 'Added to compare' : 'Removed from compare');
                  }}
                />

                {/* Unified Shortlist toggle button — top-right */}
                <button
                  type="button"
                  onClick={e => toggleCurated(project.id, e)}
                  aria-label={isOnDashboard(project.id) ? `Remove ${project.name} from shortlist` : `Save ${project.name} to shortlist`}
                  aria-pressed={isOnDashboard(project.id)}
                  title={isOnDashboard(project.id) ? 'Remove from shortlist' : 'Save to shortlist'}
                  className={`absolute right-3 top-3 z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] border transition-colors duration-150 ${isOnDashboard(project.id)
                    ? 'border-[var(--primary-strong)] bg-[var(--primary-strong)] text-white'
                    : 'border-white/20 bg-[#161513]/75 text-white hover:bg-[var(--primary-strong)]'
                  }`}
                >
                  <Bookmark className={`h-4 w-4 ${isOnDashboard(project.id) ? 'fill-current' : ''}`} aria-hidden="true" />
                </button>
              </div>
            ))}

            {/* Guest placeholder cards */}
            {hasGuestLockedProjects && Array.from({ length: 3 }).map((_, i) => (
              <GuestGate
                key={`placeholder-${i}`}
                isGuest={true}
                label={i === 0 ? `+${filtered.length - effectiveVisibleCount} more projects — sign up to see all` : undefined}
                blur={true}
              >
                <div className="bg-white border border-[var(--border)] rounded-[var(--radius)] h-[360px]" />
              </GuestGate>
            ))}
          </div>
        ) : (
          // LIST VIEW
          <div className="space-y-3">
            {visibleProjects.map((project, index) => {
              const minPrice = project.unitConfigs?.length
                ? Math.min(...project.unitConfigs.map(u => u.price)) : 0;
              const configs = Array.from(new Set((project.unitConfigs || []).map(u => u.type || 'Unit')));
              const listScore = scoreMap.get(project.id);
              const listBreakdown = breakdownMap.get(project.id) ?? null;
              return (
                <div key={project.id}
                  className="relative bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius)]
                    shadow-[var(--shadow-sm)] hover:shadow-[var(--shadow)] transition-shadow"
                >
                  <Link href={`/projects/${project.slug}`} className="flex gap-4 p-4 pr-28">
                    <div className="w-24 h-24 sm:w-32 sm:h-24 flex-shrink-0 rounded-[var(--radius-xs)] overflow-hidden bg-[var(--surface-raised)]">
                      {project.images?.[0]
                        ? <div className="relative w-24 h-24 sm:w-32 sm:h-24"><Image src={project.images[0]} alt={project.name} fill loading="lazy" decoding="async" className="object-cover" sizes="128px" /></div>
                        : <div className="w-full h-full flex items-center justify-center">
                          <Building2 className="w-6 h-6 text-[var(--text-muted)]" />
                        </div>
                      }
                    </div>
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-bold text-[var(--text-primary)] line-clamp-1"
                            style={{ fontFamily: 'var(--font-display)' }}>
                            {project.name}
                          </h3>
                          <p className="text-xs text-[var(--text-muted)] flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                            {project.location}, {project.city}
                          </p>
                        </div>
                        {typeof listScore === 'number' && (
                          <PropertyFitBadge score={listScore} breakdown={listBreakdown} />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className="text-lg font-bold text-[var(--text-primary)]"
                          style={{ fontFamily: 'var(--font-display)' }}
                        >
                          {formatINR(minPrice)}
                        </span>
                        {configs.slice(0, 3).map(c => (
                          <span
                            key={c}
                            className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2 py-0.5 font-mono text-xs font-medium text-[var(--text-secondary)]"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
                        {project.reraStatus === 'registered' && project.reraId && (
                          <span className="flex items-center gap-1 text-[var(--success)] font-semibold">
                            <ShieldCheck className="w-3.5 h-3.5" /> RERA
                          </span>
                        )}
                        <span>{project.constructionStatus?.replace(/_/g, ' ')}</span>
                      </div>
                    </div>
                  </Link>
                  {/* Actions — outside Link */}
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={e => toggleCurated(project.id, e)}
                      aria-label={isOnDashboard(project.id) ? `Remove ${project.name} from shortlist` : `Save ${project.name} to shortlist`}
                      aria-pressed={isOnDashboard(project.id)}
                      className={`flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border px-3 py-2 text-xs font-semibold transition-colors duration-150 ${isOnDashboard(project.id)
                        ? 'border-[var(--primary-strong)] bg-[var(--primary-strong)] text-white'
                        : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]'
                      }`}
                    >
                      <Bookmark className={`h-3.5 w-3.5 ${isOnDashboard(project.id) ? 'fill-current' : ''}`} aria-hidden="true" />
                      <span className="hidden whitespace-nowrap sm:inline">
                        {isOnDashboard(project.id) ? 'Shortlisted' : 'Shortlist'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </div>
        {canLoadMoreProjects && (
          <div ref={loadMoreSentinelRef} className="flex justify-center pt-6">
            <Button
              onClick={() => setVisibleCount(count => Math.min(count + PROJECT_PAGE_SIZE, filtered.length))}
            >
              Load more
            </Button>
          </div>
        )}
      </div>

      {/* Mobile filter bottom sheet (portal: escapes the toolbar stacking context, covers the bottom nav) */}
      {typeof document !== 'undefined' &&
        isMobile &&
        createPortal(
          <AnimatePresence>
            {showFilters && (
              <motion.div
                key="filters-layer"
                initial={reduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={reduceMotion ? { duration: 0 } : fadeIn}
                className="fixed inset-0 z-[100] bg-black/50"
                onClick={() => setShowFilters(false)}
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Filters"
                  initial={reduceMotion ? false : { y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={reduceMotion ? { duration: 0 } : sheetSpring}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-0 left-0 right-0 flex max-h-[85vh] flex-col rounded-t-[20px] border-t border-[var(--border)] bg-[var(--surface)]"
                >
                  <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-[var(--border)]" />
                  {filterPanel}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

export default function ExploreClient({ initialProjects }: { initialProjects: Project[] }) {
  return (
    <Suspense fallback={null}>
      <ExplorePageContent initialProjects={initialProjects} />
    </Suspense>
  );
}
