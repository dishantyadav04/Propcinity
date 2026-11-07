'use client';

import { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import SectionContainer from '@/components/layout/SectionContainer';
import ProjectCard from '@/components/property/ProjectCard';
import { Project, UnitConfig } from '@/types/project';
import { UserIntent } from '@/types/user';
import { Sparkles, X, ArrowRight, Plus } from 'lucide-react';
import Link from 'next/link';
import Skeleton from '@/components/ui/Skeleton';
import { toast } from 'sonner';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { fadeIn } from '@/lib/motion';
import { getWeightedMatchPercent } from '@/lib/match-score';
import { bhkMatchLevel } from '@/lib/matched-units';
import { WeightedMatchBreakdown } from '@/lib/weight-calculator';
import { storage, STORAGE_KEYS } from '@/lib/storage';
import { useGuestMode } from '@/hooks/useGuestMode';
import PersonalizedWelcome from '@/components/onboarding/PersonalizedWelcome';
import { fetchIntentFromSupabase } from '@/lib/intent-sync';
import { INTENT_EVENT } from '@/lib/cloud-sync';
import { projectsCache } from '@/lib/projects-client-cache';
import { rankProjectsByIntent, getDashboardIds, removeFromDashboard, restoreRemovedMatches } from '@/lib/dashboard-list';
import { useDashboardSelection } from '@/hooks/useDashboardSelection';

function getSmartMatchLabel(project: Project, intent: any): string | null {
  if (!intent) return null;
  const types = (project.unitConfigs || []).map((u) => (u.type || '').toLowerCase());
  const uMax = intent.budget?.isOpenMax ? Infinity : (intent.budget?.max || Infinity);
  const prices = (project.unitConfigs || []).map((u) => u.price).filter(Boolean);
  const pMin = prices.length ? Math.min(...prices) : 0;

  const hasExactBHK = intent.bhkType?.length > 0
    ? bhkMatchLevel(types, intent.bhkType).level === 'exact'
    : true;

  const slightlyOver = pMin > uMax && uMax > 0 && pMin <= uMax * 1.2;

  if (!hasExactBHK && types.length > 0) {
    return null; // Config info is already visible on the card
  }
  if (slightlyOver) return 'Slightly above budget';

  if (intent.subLocations?.length > 0) {
    const pLoc = (project.location || '').toLowerCase();
    const exactLoc = intent.subLocations.some((sl: string) => {
      const s = sl.toLowerCase();
      return pLoc.includes(s) || s.includes(pLoc);
    });
    if (!exactLoc) return 'Nearby area';
  }

  return null;
}

// Module-level: survives navigating away and back, so we don't re-query Supabase on every visit
let lastSavedPullAt = 0;

export default function DashboardPage() {
  const router = useRouter();
  const { isGuest, isChecking } = useGuestMode();

  // Start from whatever is already in memory (client-side navigation) so coming back
  // to the Dashboard shows cards instantly instead of a skeleton + refetch.
  // On a hard load the cache is empty and the page is still a skeleton during hydration
  // (useGuestMode reports "checking"), so server and client HTML match.
  const [projects, setProjects] = useState<Project[]>(() => projectsCache.getStale()?.data ?? []);
  const [userIntent, setUserIntent] = useState<UserIntent | null>(
    () => (typeof window === 'undefined' ? null : storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null))
  );
  const [isLoading, setIsLoading] = useState(() => projectsCache.getStale() === null);
  const [storageReady, setStorageReady] = useState(() => typeof window !== 'undefined');
  const [intentChecked, setIntentChecked] = useState(false);

  // curated + rejected come from one shared hook (also used by Explorer)
  const { curatedIds, rejectedIds, ready: selectionReady } = useDashboardSelection(true);
  const [userName, setUserName] = useState<string>(
    () => (typeof window === 'undefined' ? '' : ((storage.get<any>(STORAGE_KEYS.USER_INTENT, null)?.name as string | undefined)?.split(' ')[0] || ''))
  );

  const { aiScoreMap, scoreBreakdownMap, rankedList } = useMemo(() => {
    if (!userIntent) return { aiScoreMap: new Map<string, number>(), scoreBreakdownMap: new Map<string, WeightedMatchBreakdown>(), rankedList: [] as ReturnType<typeof rankProjectsByIntent> };
    const weighted = rankProjectsByIntent(projects, userIntent);
    const scoreMap = new Map<string, number>();
    const breakdownMap = new Map<string, WeightedMatchBreakdown>();
    weighted.forEach(s => { scoreMap.set(s.id, s.percent); breakdownMap.set(s.id, s.breakdown); });
    return { aiScoreMap: scoreMap, scoreBreakdownMap: breakdownMap, rankedList: weighted };
  }, [projects, userIntent]);

  useEffect(() => {
    const loadFromStorage = () => {
      const intent = storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null);
      const name = (intent as any)?.name?.split(' ')[0] || '';

      // Keep the same object when nothing changed so focus/visibility events
      // (very frequent on mobile) do not re-rank and re-render every card.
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
              const remoteName = (remoteIntent as any)?.name?.split(' ')[0] || '';
              if (remoteName) setUserName(remoteName);
            }
          })
          .catch(() => undefined)
          .finally(() => setIntentChecked(true));
      }
    };

    loadFromStorage();

    // Also fetch saved projects from Supabase and merge
    const loadSavedFromSupabase = async () => {
      if (Date.now() - lastSavedPullAt < 5 * 60 * 1000) return; // already pulled recently
      lastSavedPullAt = Date.now();
      try {
        const { createClient } = await import('@/lib/supabase');
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { data } = await supabase
          .from('saved_projects')
          .select('project_id')
          .eq('user_id', user.id);
        if (!data?.length) return;
        const remoteIds = data.map((r: any) => r.project_id);
        const localIds = storage.get<string[]>(STORAGE_KEYS.SAVED_IDS, []);
        const merged = Array.from(new Set([...localIds, ...remoteIds]));
        storage.set(STORAGE_KEYS.SAVED_IDS, merged);
      } catch {
        // Supabase unavailable — localStorage fallback is fine
      }
    };
    loadSavedFromSupabase();

    const handleFocus = () => loadFromStorage();
    window.addEventListener(INTENT_EVENT, handleFocus); // preferences changed on another device
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') loadFromStorage();
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener(INTENT_EVENT, handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    // Stale-while-revalidate: show what we have immediately, refresh quietly in the background
    const cached = projectsCache.getStale();
    if (cached) {
      setProjects(cached.data);
      setIsLoading(false);
      if (!cached.isStale) return; // still fresh → no network call at all
    }

    const controller = new AbortController();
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
      })
      .catch(err => {
        if (err.name !== 'AbortError') {
          console.error('Projects fetch failed:', err);
          if (!projectsCache.getStale()) setProjects([]); // keep showing stale data if we have it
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

  // No AI ranker — weighted scoring runs atomically in the useMemo above.
  // Cross-device sync of preferences + picks is handled globally by <CloudSync /> (newest change wins).
  // (Pushing the local intent from here on every visit could overwrite a newer one from another device.)

  // Same list Explorer uses to decide which "+" buttons are already ✓
  const dashboard = useMemo(
    () => getDashboardIds(projects, rankedList, curatedIds, rejectedIds),
    [projects, rankedList, curatedIds, rejectedIds]
  );

  const displayResults = useMemo(() => {
    if (!storageReady || !selectionReady) return [];
    const byId = new Map(projects.map(p => [p.id, p]));
    return dashboard.allIds
      .map(id => byId.get(id))
      .filter((p): p is Project => !!p);
  }, [projects, dashboard, storageReady, selectionReady]);

  const handleRemove = (id: string) => {
    removeFromDashboard(id, dashboard.autoIds.includes(id));
    toast('Removed');
  };

  const showSkeleton =
    isChecking ||
    isLoading ||
    !storageReady ||
    !intentChecked ||
    !selectionReady ||
    (curatedIds.length > 0 && projects.length === 0);

  // Skip the card entrance animation on the very first successful render so
  // cards appear instantly after the skeleton instead of fading in from
  // opacity 0 (which read as a blank flash). Later renders (filter changes,
  // re-adds) still animate.
  const hasRenderedOnce = useRef(false);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (!showSkeleton) hasRenderedOnce.current = true;
  }, [showSkeleton]);

  // Server redirect (Task 3) handles this first; these are client-side fallbacks
  if (isGuest && !isChecking) return null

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
      <div className="bg-white border-b border-[var(--border)] pb-8">
        <SectionContainer wide>
          <div className="space-y-2">
              <div className="flex items-center gap-2 text-[var(--primary)] text-xs font-bold uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Your Matches</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}>
                {userName ? `${userName}'s Top Picks` : 'Your Top Picks'}
              </h1>
              <p className="text-sm text-[var(--text-secondary)] flex items-center gap-1.5">
                {dashboard.extraIds.length > 0
                  ? `${dashboard.autoIds.length} matched to your preferences · ${dashboard.extraIds.length} added by you`
                  : 'Smart-matched based on your preferences'}
              </p>
              {rejectedIds.length > 0 && (
                <button
                  onClick={() => { restoreRemovedMatches(); toast('Removed matches restored'); }}
                  className="text-xs font-bold text-[var(--primary)] underline"
                >
                  Restore {rejectedIds.length} removed {rejectedIds.length === 1 ? 'match' : 'matches'}
                </button>
              )}
            </div>
        </SectionContainer>
      </div>

      <SectionContainer wide className="py-6">
        <AnimatePresence initial={false}>
          {displayResults.length === 0 ? (
            <motion.div key="empty" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }}
              transition={reduceMotion ? { duration: 0 } : fadeIn}
              className="flex flex-col items-center justify-center py-24 text-center space-y-5">
              <div className="w-20 h-20 bg-[var(--primary-light)] rounded-full flex items-center justify-center">
                <Sparkles className="w-9 h-9 text-[var(--primary)]" />
              </div>
              <h3 className="text-xl font-black text-[var(--text-primary)]">No matches yet</h3>
              <p className="text-sm text-[var(--text-secondary)] max-w-xs">
                Add projects from Explorer or update your preferences.
              </p>
              <Link href="/explore"
                className="flex items-center gap-2 px-6 py-3 bg-[var(--primary)] text-white
                  font-bold rounded-[var(--radius)] shadow-[var(--shadow-primary)]">
                <Plus className="w-4 h-4" /> Explore Projects
              </Link>
            </motion.div>
          ) : (
            <div key="grid" className="animate-tab-in space-y-6">
              <div className="card-grid">
                {displayResults.map((project, index) => (
                  <motion.div key={project.id}
                    initial={reduceMotion ? false : hasRenderedOnce.current ? { opacity: 0 } : false}
                    animate={{ opacity: 1 }}
                    transition={reduceMotion ? { duration: 0 } : {
                      ...fadeIn,
                      delay: hasRenderedOnce.current ? Math.min(index, 8) * 0.04 : 0,
                    }}
                    className="relative group"
                  >
                    <ProjectCard
                      project={project}
                      index={index}
                      hideRiskBadge={true}
                      hideCuratedButton={true}
                      priority={index === 0}
                      matchScore={userIntent ? (aiScoreMap.get(project.id) ?? getWeightedMatchPercent(project, userIntent)) : undefined}
                      matchBreakdown={userIntent ? (scoreBreakdownMap.get(project.id) ?? null) : null}
                    />

                    {userIntent && (() => {
                      const fallbackLabel = getSmartMatchLabel(project, userIntent);
                      if (!fallbackLabel) return null;
                      return (
                        <div className="absolute top-3 left-3 z-10 pointer-events-none flex flex-col gap-1">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold whitespace-nowrap shadow-sm bg-blue-50 text-blue-700">
                            {fallbackLabel}
                          </span>
                        </div>
                      );
                    })()}

                    <button
                      onClick={() => handleRemove(project.id)}
                      title="Remove from dashboard"
                      className="absolute top-3 right-3 z-10 w-7 h-7 rounded-full
                        bg-black/40 text-white backdrop-blur-sm
                        flex items-center justify-center
                        opacity-60 hover:opacity-100
                        hover:bg-[var(--danger)] [@media(hover:hover)]:hover:scale-110
                        transition-all duration-150 shadow-sm"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </motion.div>
                ))}
              </div>

              <div className="flex justify-center pt-4">
                <Link href="/explore"
                  className="flex items-center gap-2 px-6 py-3 bg-white
                    border-2 border-[var(--border-strong)] text-[var(--text-primary)]
                    text-sm font-bold rounded-[var(--radius)]
                    hover:border-[var(--primary)] transition-colors">
                  <Plus className="w-4 h-4" /> Add More from Explorer
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          )}
        </AnimatePresence>
      </SectionContainer>
    </div>
  );
}
