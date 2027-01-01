'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import SectionContainer from '@/components/layout/SectionContainer';
import ProjectCard from '@/components/property/ProjectCard';
import { Project } from '@/types/project';
import { UserIntent } from '@/types/user';
import { Compass, X, Plus, AlertCircle, RefreshCw, SlidersHorizontal, Wallet } from 'lucide-react';
import Link from 'next/link';
import Skeleton from '@/components/ui/Skeleton';
import { toast } from 'sonner';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { fadeIn } from '@/lib/motion';
import { bhkMatchLevel } from '@/lib/matched-units';
import { scoreProjectCatalog } from '@/lib/property-score';
import { useFinanceProfile } from '@/hooks/useFinanceProfile';
import { storage, STORAGE_KEYS } from '@/lib/storage';
import { useGuestMode } from '@/hooks/useGuestMode';
import { fetchIntentFromSupabase } from '@/lib/intent-sync';
import { INTENT_EVENT } from '@/lib/cloud-sync';
import { projectsCache } from '@/lib/projects-client-cache';
import { rankProjectsUnified, getDashboardIds, addToDashboard, removeFromDashboard, restoreRemovedMatches } from '@/lib/dashboard-list';
import { useDashboardSelection } from '@/hooks/useDashboardSelection';
import { AUTH_SIGNUP_HREF } from '@/lib/auth-links';

function getSmartMatchLabel(project: Project, intent: UserIntent | null): string | null {
  if (!intent) return null;
  const types = (project.unitConfigs || []).map((u) => (u.type || '').toLowerCase());
  const uMax = intent.budget?.isOpenMax ? Infinity : (intent.budget?.max || Infinity);
  const prices = (project.unitConfigs || []).map((u) => u.price).filter(Boolean);
  const pMin = prices.length ? Math.min(...prices) : 0;

  const hasExactBHK = intent.bhkType?.length > 0
    ? bhkMatchLevel(types, intent.bhkType).level === 'exact'
    : true;

  const slightlyOver = pMin > uMax && uMax > 0 && pMin <= uMax * 1.2;

  if (!hasExactBHK && types.length > 0) return null;
  if (slightlyOver) return 'Slightly above budget';

  return null;
}

let lastSavedPullAt = 0;

export default function DashboardPage() {
  const { isGuest, isChecking } = useGuestMode();
  const { finance, ready: financeReady } = useFinanceProfile();

  const [projects, setProjects] = useState<Project[]>(() => projectsCache.getStale()?.data ?? []);
  const [userIntent, setUserIntent] = useState<UserIntent | null>(
    () => (typeof window === 'undefined' ? null : storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null))
  );
  const [isLoading, setIsLoading] = useState(() => projectsCache.getStale() === null);
  const [fetchError, setFetchError] = useState(false);
  const [storageReady, setStorageReady] = useState(() => typeof window !== 'undefined');
  const [intentChecked, setIntentChecked] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'picks' | 'matched'>('all');

  const { curatedIds, rejectedIds, ready: selectionReady } = useDashboardSelection(true);
  const [userName, setUserName] = useState<string>(
    () => (typeof window === 'undefined' ? '' : ((storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null)?.name)?.split(' ')[0] || ''))
  );

  const { rankedList, scoreMap, breakdownMap } = useMemo(() => {
    const activeFinance = financeReady ? finance : null;
    const { scoreMap: nextScores, breakdownMap: nextBreakdowns } = scoreProjectCatalog(projects, {
      intent: userIntent,
      finance: activeFinance,
    });
    const ranked = rankProjectsUnified(projects, {
      intent: userIntent,
      finance: activeFinance,
      precomputed: nextBreakdowns,
    });
    return {
      rankedList: ranked,
      scoreMap: nextScores,
      breakdownMap: nextBreakdowns,
    };
  }, [projects, userIntent, finance, financeReady]);

  const fetchProjectsFromApi = useCallback((controller: AbortController) => {
    const timeout = setTimeout(() => controller.abort(), 10000);

    fetch('/api/projects', { signal: controller.signal })
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(data => {
        const list = Array.isArray(data) ? data : [];
        setProjects(list);
        projectsCache.set(list);
        setFetchError(false);
      })
      .catch(err => {
        if (err.name !== 'AbortError') {
          console.error('Projects fetch failed:', err);
          if (!projectsCache.getStale()) {
            setProjects([]);
            setFetchError(true);
          }
        }
      })
      .finally(() => {
        clearTimeout(timeout);
        setIsLoading(false);
      });

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  const loadProjects = useCallback((force = false) => {
    const cached = projectsCache.getStale();
    if (cached && !force) {
      setProjects(cached.data);
      setIsLoading(false);
      setFetchError(false);
      if (!cached.isStale) return;
    }

    if (force) setIsLoading(true);
    setFetchError(false);

    const controller = new AbortController();
    return fetchProjectsFromApi(controller);
  }, [fetchProjectsFromApi]);

  useEffect(() => {
    const loadFromStorage = () => {
      const intent = storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null);
      const name = intent?.name?.split(' ')[0] || '';
      setUserIntent(prev => (JSON.stringify(prev) === JSON.stringify(intent) ? prev : intent));
      setUserName(name);
      setStorageReady(true);

      if (intent) {
        setIntentChecked(true);
      } else {
        fetchIntentFromSupabase()
          .then(remoteIntent => {
            if (remoteIntent) {
              storage.set(STORAGE_KEYS.USER_INTENT, remoteIntent);
              setUserIntent(remoteIntent as UserIntent);
              const remoteName = (remoteIntent as UserIntent)?.name?.split(' ')[0] || '';
              if (remoteName) setUserName(remoteName);
            }
          })
          .catch(() => undefined)
          .finally(() => setIntentChecked(true));
      }
    };

    loadFromStorage();

    // Merge legacy SAVED_IDS into CURATED_IDS once so nothing ever disappears during unification.
    const legacySaved = storage.get<string[]>(STORAGE_KEYS.SAVED_IDS, []);
    if (legacySaved.length > 0) {
      const currentCurated = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []);
      const merged = Array.from(new Set([...currentCurated, ...legacySaved]));
      if (merged.length !== currentCurated.length) {
        storage.set(STORAGE_KEYS.CURATED_IDS, merged);
        window.dispatchEvent(new Event('curatedUpdated'));
      }
    }

    const loadSavedFromSupabase = async () => {
      if (Date.now() - lastSavedPullAt < 5 * 60 * 1000) return;
      lastSavedPullAt = Date.now();
      try {
        const { createClient } = await import('@/lib/supabase');
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { data, error } = await supabase
          .from('saved_projects')
          .select('project_id')
          .eq('user_id', user.id);
        if (error) return;
        const remoteIds = (data ?? []).map((r: { project_id: string }) => r.project_id);
        storage.set(STORAGE_KEYS.SAVED_IDS, remoteIds);
        if (remoteIds.length > 0) {
          const cur = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []);
          const merged = Array.from(new Set([...cur, ...remoteIds]));
          if (merged.length !== cur.length) {
            storage.set(STORAGE_KEYS.CURATED_IDS, merged);
            window.dispatchEvent(new Event('curatedUpdated'));
          }
        }
      } catch {
        // localStorage fallback is fine
      }
    };
    void loadSavedFromSupabase();

    const handleFocus = () => loadFromStorage();
    window.addEventListener(INTENT_EVENT, handleFocus);
    window.addEventListener('propcinity:intent-updated', handleFocus);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') loadFromStorage();
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener(INTENT_EVENT, handleFocus);
      window.removeEventListener('propcinity:intent-updated', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const cached = projectsCache.getStale();
    if (cached) {
      queueMicrotask(() => {
        if (!active) return;
        setProjects(cached.data);
        setIsLoading(false);
        setFetchError(false);
      });
      if (!cached.isStale) {
        return () => {
          active = false;
        };
      }
    }

    const controller = new AbortController();
    const abortFetch = fetchProjectsFromApi(controller);
    return () => {
      active = false;
      abortFetch();
    };
  }, [fetchProjectsFromApi]);

  const dashboard = useMemo(
    () => getDashboardIds(projects, rankedList, curatedIds, rejectedIds),
    [projects, rankedList, curatedIds, rejectedIds]
  );

  const { allProjects, pickProjects, matchedProjects } = useMemo(() => {
    if (!storageReady || !selectionReady) {
      return { allProjects: [] as Project[], pickProjects: [] as Project[], matchedProjects: [] as Project[] };
    }
    const byId = new Map(projects.map(p => [p.id, p]));
    const picksSet = new Set(curatedIds);
    const all = dashboard.allIds.map(id => byId.get(id)).filter((p): p is Project => !!p);
    const picks = curatedIds.map(id => byId.get(id)).filter((p): p is Project => !!p);
    const matched = dashboard.autoIds
      .filter(id => !picksSet.has(id) || activeTab === 'matched')
      .map(id => byId.get(id))
      .filter((p): p is Project => !!p);
    return { allProjects: all, pickProjects: picks, matchedProjects: matched };
  }, [projects, dashboard, curatedIds, storageReady, selectionReady, activeTab]);

  const displayResults = activeTab === 'picks'
    ? pickProjects
    : activeTab === 'matched'
      ? matchedProjects
      : allProjects;

  const handleRemove = (project: Project) => {
    const isAuto = dashboard.autoIds.includes(project.id);
    removeFromDashboard(project.id, isAuto);
    toast(`Removed ${project.name} from shortlist`, {
      duration: 6000,
      action: {
        label: 'Undo',
        onClick: () => {
          addToDashboard(project.id);
          toast('Restored to shortlist');
        },
      },
    });
  };

  const showSkeleton =
    isChecking ||
    isLoading ||
    !storageReady ||
    !intentChecked ||
    !selectionReady ||
    (curatedIds.length > 0 && projects.length === 0 && !fetchError);

  const [hasRenderedOnce, setHasRenderedOnce] = useState(false);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (showSkeleton || hasRenderedOnce) return;
    const frame = window.requestAnimationFrame(() => {
      setHasRenderedOnce(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [showSkeleton, hasRenderedOnce]);

  if (showSkeleton) {
    return (
      <SectionContainer wide className="space-y-8 py-10">
        <Skeleton className="h-10 w-48" />
        <div className="card-grid">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <Skeleton key={i} className="h-[380px] rounded-[var(--radius)]" />
          ))}
        </div>
      </SectionContainer>
    );
  }

  return (
    <div className="min-h-screen pb-28">
      <div className="border-b border-[var(--border)] bg-[var(--surface)]">
        <SectionContainer wide className="py-6 sm:py-8 space-y-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-1.5">
              <h1
                className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {userName ? `${userName}'s shortlist` : 'Your shortlist'}
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                {pickProjects.length > 0
                  ? `${pickProjects.length} saved pick${pickProjects.length === 1 ? '' : 's'} and ${dashboard.autoIds.length} preference-ranked matches.`
                  : 'Ranked from your saved budget, locality, and configuration brief.'}
              </p>
              {rejectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => { restoreRemovedMatches(); toast('Removed matches restored'); }}
                  className="cursor-pointer text-xs font-semibold text-[var(--primary-strong)] underline underline-offset-4 hover:text-[var(--text-primary)]"
                >
                  Restore {rejectedIds.length} removed {rejectedIds.length === 1 ? 'match' : 'matches'}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/profile/preferences#finances"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
              >
                <Wallet className="h-4 w-4" aria-hidden="true" />
                {financeReady ? 'My finances' : 'Add finances'}
              </Link>
              <Link
                href="/brief"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                {userIntent ? 'Edit brief' : 'Set 60s brief'}
              </Link>
              <Link
                href="/explore"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--surface-dark)] px-4 py-2 text-sm font-semibold text-[var(--text-inverse)] transition-colors duration-150 hover:bg-[var(--primary-strong)]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add from Explore
              </Link>
              <Link
                href="/compare"
                className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--text-primary)]"
              >
                Compare
              </Link>
            </div>
          </div>

          {/* Guest local-sync reassurance strip */}
          {isGuest && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] px-4 py-3 text-xs">
              <span className="text-[var(--text-secondary)]">
                Your shortlist and buyer brief are saved locally on this device.
              </span>
              <Link
                href={AUTH_SIGNUP_HREF}
                className="font-semibold text-[var(--primary-strong)] underline underline-offset-4 hover:text-[var(--text-primary)]"
              >
                Create free account to sync across devices
              </Link>
            </div>
          )}

          {/* Unified Shortlist segmentation tabs */}
          <div role="tablist" aria-label="Shortlist views" className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all' as const, label: `All (${allProjects.length})` },
              { id: 'picks' as const, label: `Your Picks (${pickProjects.length})` },
              { id: 'matched' as const, label: `Recommended for you (${dashboard.autoIds.length})` },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-10 cursor-pointer rounded-[var(--radius-xs)] border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === tab.id
                    ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-[var(--text-inverse)]'
                    : 'border-[var(--border-strong)] bg-[var(--background)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </SectionContainer>
      </div>

      <SectionContainer wide className="py-6 sm:py-8">
        {fetchError ? (
          <div
            role="alert"
            className="mx-auto flex max-w-md flex-col items-center justify-center rounded-[var(--radius)] border border-[var(--danger)]/30 bg-[var(--surface)] px-6 py-14 text-center space-y-4"
          >
            <AlertCircle className="h-8 w-8 text-[var(--danger)]" aria-hidden="true" />
            <div className="space-y-1.5">
              <h2 className="text-xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                Could not load your shortlist
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Your saved picks and preferences are safe. Check your connection and try again.
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadProjects(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--primary-hover)]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry loading projects
            </button>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {displayResults.length === 0 ? (
              <motion.div
                key="empty"
                initial={reduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={reduceMotion ? { duration: 0 } : fadeIn}
                className="mx-auto flex max-w-md flex-col items-center justify-center rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-6 py-16 text-center space-y-4"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] text-[var(--text-primary)]">
                  <Compass className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                    {activeTab === 'picks' ? 'No saved picks yet' : 'No projects in your shortlist yet'}
                  </h2>
                  <p className="text-sm text-[var(--text-secondary)]">
                    {activeTab === 'picks'
                      ? 'Tap the bookmark icon on any project card in Explore to keep it in Your Picks.'
                      : 'Add projects from Explore or set your buyer brief to see recommended projects.'}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2.5">
                  <Link
                    href="/explore"
                    className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-5 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-sm)] transition-colors duration-150 hover:bg-[var(--primary-hover)]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Explore Projects
                  </Link>
                  {!userIntent && (
                    <Link
                      href="/brief"
                      className="inline-flex min-h-11 items-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-5 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)]"
                    >
                      Set 60s brief
                    </Link>
                  )}
                </div>
              </motion.div>
            ) : (
              <div key="grid" className="animate-tab-in space-y-8">
                <div className="card-grid">
                  {displayResults.map((project, index) => (
                    <motion.div
                      key={project.id}
                      initial={reduceMotion ? false : hasRenderedOnce ? { opacity: 0 } : false}
                      animate={{ opacity: 1 }}
                      transition={reduceMotion ? { duration: 0 } : {
                        ...fadeIn,
                        delay: hasRenderedOnce ? Math.min(index, 8) * 0.04 : 0,
                      }}
                      className="group relative"
                    >
                      <ProjectCard
                        project={project}
                        index={index}
                        hideRiskBadge={false}
                        hideCuratedButton={true}
                        priority={index === 0}
                        userIntent={userIntent}
                        finance={financeReady ? finance : null}
                        matchScore={scoreMap.get(project.id)}
                        matchBreakdown={breakdownMap.get(project.id)}
                      />

                      {userIntent && (() => {
                        const fallbackLabel = getSmartMatchLabel(project, userIntent);
                        if (!fallbackLabel) return null;
                        return (
                          <div className="pointer-events-none absolute left-3 top-12 z-10 flex flex-col gap-1">
                            <span className="inline-flex items-center whitespace-nowrap rounded-[var(--radius-xs)] border border-[var(--warning)]/30 bg-[var(--warning-light)] px-2 py-0.5 text-xs font-semibold text-[var(--warning)] shadow-[var(--shadow-sm)]">
                              {fallbackLabel}
                            </span>
                          </div>
                        );
                      })()}

                      <button
                        type="button"
                        onClick={() => handleRemove(project)}
                        title="Remove from shortlist"
                        aria-label={`Remove ${project.name} from shortlist`}
                        className="absolute right-3 top-3 z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] border border-white/20 bg-[#161513]/75 text-white transition-colors duration-150 hover:border-[var(--danger)] hover:bg-[var(--danger)]"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </motion.div>
                  ))}
                </div>

                <div className="flex justify-center border-t border-[var(--border)] pt-6">
                  <Link
                    href="/explore"
                    className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-6 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--text-primary)]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Browse more projects
                  </Link>
                </div>
              </div>
            )}
          </AnimatePresence>
        )}
      </SectionContainer>
    </div>
  );
}
