'use client';

import { useEffect, useState, useMemo, useRef, Suspense } from "react";
import Image from "next/image";
import { useSearchParams, useRouter } from "next/navigation";
import { Project, UnitConfig } from "@/types/project";
import { UserIntent } from "@/types/user";
import { formatINR } from "@/lib/finance-calculations";
import { getRepresentativeUnit } from "@/lib/matched-units";
import { formatPossession, matchesPreference, scoreMatchedUnit } from "@/lib/match-score";
import { isLocationMatch } from "@/services/fit-analysis";
import { stripAmenityPrefix } from "@/lib/amenity-icons";
import { CheckCircle2, XCircle, ArrowLeft, Plus, Loader2, ChevronLeft, ChevronRight, X, Scale } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { useGuestMode } from "@/hooks/useGuestMode";
import { GUEST_LIMITS } from "@/lib/guest-config";
import GuestGate from "@/components/ui/GuestGate";
import { storage, STORAGE_KEYS } from "@/lib/storage";
import { projectsCache } from "@/lib/projects-client-cache";
import { INTENT_EVENT } from "@/lib/cloud-sync";

type Row = {
  label: string;
  render: (p: Project) => React.ReactNode;
  /** Comparable value used to flag rows where projects differ. */
  key?: (p: Project) => string | number | null;
};

function CompareContent() {
  const router = useRouter();
  const { isGuest: isGuestRaw, isChecking } = useGuestMode();
  const isGuest = !isChecking && isGuestRaw;
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const searchParams = useSearchParams();
  const idsParam = searchParams?.get('ids');

  // Saved onboarding intent — null for guests / users who skipped onboarding.
  // When null, the table falls back to today's generic behavior unchanged.
  const [intent, setIntent] = useState<UserIntent | null>(null);
  useEffect(() => {
    const read = () => setIntent(storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null));
    read();
    window.addEventListener(INTENT_EVENT, read); // preferences changed on another device
    return () => window.removeEventListener(INTENT_EVENT, read);
  }, []);

  // Tracks the user's Keep/Remove choice for a project that's missing one of
  // their selected BHK types — asked once per project per session, per PRD §4.3.
  const [missingConfigChoice, setMissingConfigChoice] = useState<Record<string, 'keep' | 'pending'>>({});

  useEffect(() => {
    const stored = storage.get<Project[]>(STORAGE_KEYS.COMPARE_ITEMS, []);

    if (idsParam) {
      const ids = idsParam.split(',').filter(Boolean);
      const fromStore = stored.filter(p => ids.includes(p.id));

      if (fromStore.length === ids.length) {
        setProjects(fromStore);
        setIsLoading(false);
        return;
      }

      const cachedAll = projectsCache.get();
      if (cachedAll) {
        setProjects(cachedAll.filter(p => ids.includes(p.id)));
        setIsLoading(false);
        return;
      }

      fetch('/api/projects')
        .then(r => r.json())
        .then((all: Project[]) => {
          projectsCache.set(all);
          setProjects(all.filter(p => ids.includes(p.id)));
        })
        .catch(console.error)
        .finally(() => setIsLoading(false));
      return;
    }

    if (stored.length > 0) {
      setProjects(stored);
      setIsLoading(false);
      return;
    }

    setIsLoading(false);
  }, [idsParam]);

  // ── Horizontal scroll: refs, drag-to-scroll, and arrow-button state ──
  const scrollRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartScrollLeftRef = useRef(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollButtons = () => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
  };

  useEffect(() => {
    updateScrollButtons();
    window.addEventListener('resize', updateScrollButtons);
    return () => window.removeEventListener('resize', updateScrollButtons);
  }, [projects]);

  const scrollByAmount = (amount: number) => {
    scrollRef.current?.scrollBy({ left: amount, behavior: 'smooth' });
  };

  const removeProject = (id: string) => {
    const stored = storage.get<Project[]>(STORAGE_KEYS.COMPARE_ITEMS, []);
    storage.set(STORAGE_KEYS.COMPARE_ITEMS, stored.filter(p => p.id !== id));
    setProjects(prev => prev.filter(p => p.id !== id));
    window.dispatchEvent(new Event('compareUpdated'));
    toast('Removed from compare');
  };

  const removeProjectFromCompare = (id: string) => {
    removeProject(id);
  };

  const keepDespiteMissingConfig = (id: string) => {
    setMissingConfigChoice(prev => ({ ...prev, [id]: 'keep' }));
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el) return;
    isDraggingRef.current = true;
    dragStartXRef.current = e.pageX - el.offsetLeft;
    dragStartScrollLeftRef.current = el.scrollLeft;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!isDraggingRef.current || !el) return;
    e.preventDefault();
    const x = e.pageX - el.offsetLeft;
    const walk = (x - dragStartXRef.current) * 1.3;
    el.scrollLeft = dragStartScrollLeftRef.current - walk;
  };

  const handleMouseUpOrLeave = () => {
    isDraggingRef.current = false;
  };

  const allAmenities = useMemo(() => {
    const s = new Set<string>();
    projects.forEach(p => (p.amenities || []).forEach(a => s.add(a)));
    return Array.from(s).sort();
  }, [projects]);

  const pageHero = (
    <div className="sr-only md:not-sr-only border-b border-[var(--border)] bg-[var(--surface)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-5">
        <h1
          className="max-w-2xl text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight leading-[1.15]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Compare properties side by side
        </h1>
        <p
          className="mt-1.5 text-lg sm:text-xl font-semibold text-[var(--primary-strong)] tracking-tight"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Match %, price, and RERA status — in one view
        </p>
        <p className="mt-2.5 text-sm sm:text-[15px] text-[var(--text-secondary)] max-w-3xl leading-relaxed">
          See how your shortlisted Pune properties stack up on Match % score, pricing,
          RERA verification, construction progress, amenities, and more — all in a
          single, clean comparison table.
        </p>
      </div>
    </div>
  );

  if (isLoading) return (
    <div className="min-h-screen flex items-center justify-center">
      <Loader2 className="w-8 h-8 animate-spin text-[var(--primary)]" />
    </div>
  );

  if (projects.length === 0) return (
    <div className="min-h-screen bg-[var(--background)]">
      {pageHero}
      <div className="flex flex-col items-center justify-center gap-5 p-6 py-20 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-[var(--radius)] bg-[var(--primary-light)]">
          <Scale className="h-12 w-12 text-[var(--primary)]" aria-hidden="true" />
        </div>
        <h2 className="text-2xl font-black text-[var(--text-primary)]">Nothing to compare</h2>
        <p className="text-[var(--text-secondary)] max-w-sm">
          Add projects to compare using the compare bar at the bottom of any page.
        </p>
        <Link href="/explore"
          className="flex items-center gap-2 px-6 py-3 bg-[var(--primary-strong)] text-white font-bold rounded-[var(--radius)]">
          <Plus className="w-4 h-4" /> Browse Projects
        </Link>
      </div>
    </div>
  );

  const selectedBhks = intent?.bhkType?.length ? intent.bhkType : [];
  const hasIntent = !!intent;

  const unitFor = (p: Project): UnitConfig | null | undefined =>
    selectedBhks.length ? getRepresentativeUnit(p, selectedBhks[0]) : p.unitConfigs?.[0];

  const matchPercentFor = (p: Project): number | null => {
    if (!intent) return null;
    const unit = unitFor(p);
    if (!unit) return null;
    return scoreMatchedUnit(p, unit, intent).percent;
  };

  const priceFrom = (p: Project): number | null =>
    p.unitConfigs?.length ? Math.min(...p.unitConfigs.map(u => u.price)) : null;

  // Per-BHK sub-rows, only built when the user has selected BHK preferences.
  const bhkRows: Row[] = selectedBhks.map(bhk => ({
    label: `${bhk} (matched unit)`,
    key: (p: Project) => getRepresentativeUnit(p, bhk)?.price ?? null,
    render: (p: Project) => {
      const unit = getRepresentativeUnit(p, bhk);
      if (!unit) {
        const choice = missingConfigChoice[p.id];
        if (choice === 'keep') {
          return <span className="text-xs text-[var(--text-muted)]">Not available (kept anyway)</span>;
        }
        return (
          <div className="flex flex-col items-center gap-1.5">
            <span className="text-xs font-bold text-amber-600">Not available in this config</span>
            <div className="flex gap-1.5">
              <button onClick={() => keepDespiteMissingConfig(p.id)}
                className="min-h-6 text-xs font-bold px-2 py-0.5 rounded-full border border-[var(--border)] hover:bg-[var(--surface-raised)]">
                Keep
              </button>
              <button onClick={() => removeProjectFromCompare(p.id)}
                className="min-h-6 text-xs font-bold px-2 py-0.5 rounded-full bg-[var(--danger)]/10 text-[var(--danger)]">
                Remove
              </button>
            </div>
          </div>
        );
      }
      const { budgetFit } = intent ? scoreMatchedUnit(p, unit, intent) : { budgetFit: 'within' as const };
      const budgetLabel = budgetFit === 'under' ? 'Under budget' : budgetFit === 'over' ? 'Above budget' : 'Within budget';
      const budgetColor = budgetFit === 'over' ? 'text-amber-600' : 'text-[var(--success)]';
      return (
        <div className="space-y-0.5">
          <p className="font-black text-[var(--primary-strong)] text-sm">{formatINR(unit.price)}</p>
          <p className="text-xs text-[var(--text-muted)]">{unit.area} sqft</p>
          <p className={`text-xs font-bold ${budgetColor}`}>{budgetLabel}</p>
        </div>
      );
    },
  }));

  const rows: Row[] = [
    ...(hasIntent ? [{
      label: 'Match %',
      key: matchPercentFor,
      render: (p: Project) => {
        const percent = matchPercentFor(p);
        if (percent === null) return <span className="text-xs text-[var(--text-muted)]">Not enough data</span>;
        return <span className="font-black text-[var(--primary-strong)]">{percent}%</span>;
      },
    }] : []),
    ...bhkRows,
    ...(!selectedBhks.length ? [{
      label: 'Price From',
      key: priceFrom,
      render: (p: Project) => {
        const price = priceFrom(p);
        return price === null
          ? <span className="text-xs text-[var(--text-muted)]">Not listed</span>
          : <span className="font-black text-[var(--primary-strong)]">{formatINR(price)}</span>;
      }
    }, {
      label: 'Config', render: (p: Project) => (
        <span className="text-xs text-[var(--text-secondary)]">
          {Array.from(new Set((p.unitConfigs || []).map(u => u.type || 'Unit'))).join(', ') || 'Not listed'}
        </span>
      )
    }] : []),
    ...(hasIntent ? [{
      label: 'Location Match',
      render: (p: Project) => intent && isLocationMatch(p, intent)
        ? <span className="inline-flex items-center gap-1 text-xs text-[var(--success)]">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Yes
          </span>
        : <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
            <XCircle className="w-4 h-4" aria-hidden="true" /> No
          </span>,
    }] : []),
    ...(hasIntent && intent!.preferences?.length ? [{
      label: 'Your Preferences',
      render: (p: Project) => (
        <div className="flex flex-wrap gap-1 justify-center max-w-[180px]">
          {intent!.preferences.map(pref => {
            const matched = matchesPreference(p, pref);
            return (
              <span key={pref} className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${
                matched
                  ? 'bg-[var(--success)]/10 text-[var(--success)]'
                  : 'bg-[var(--surface-raised)] text-[var(--text-muted)]'
              }`}>
                {stripAmenityPrefix(pref)}
                <span className="sr-only">{matched ? ' — matched' : ' — not matched'}</span>
              </span>
            );
          })}
        </div>
      ),
    }] : []),
    {
      label: 'Builder',
      key: (p: Project) => p.builderName || null,
      render: p => <span className="text-sm font-semibold">{p.builderName || 'Not listed'}</span>
    },
    {
      label: 'RERA Status',
      key: (p: Project) => p.reraStatus ?? null,
      render: p => {
        if (p.reraStatus === 'registered') return <span className="inline-flex items-center gap-1 text-xs text-[var(--success)]"><CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Registered</span>;
        if (p.reraStatus === 'expired') return <span className="inline-flex items-center gap-1 text-xs text-[var(--danger)]"><XCircle className="w-4 h-4" aria-hidden="true" /> Expired</span>;
        if (p.reraStatus === 'pending') return <span className="text-xs text-amber-600 font-bold">Pending</span>;
        if (p.reraStatus === 'not_registered') return <span className="inline-flex items-center gap-1 text-xs text-[var(--danger)]"><XCircle className="w-4 h-4" aria-hidden="true" /> Not registered</span>;
        return <span className="text-xs text-[var(--text-muted)]">Not provided</span>;
      }
    },
    {
      label: 'Possession',
      key: (p: Project) => {
        const label = formatPossession(p);
        return label === 'Not provided' ? null : label;
      },
      render: p => <span className="text-xs">{formatPossession(p)}</span>
    },
    {
      label: 'Construction',
      key: (p: Project) => p.constructionPercent ?? null,
      render: p => {
        const percent = p.constructionPercent;
        return typeof percent === 'number' ? (
          <div className="space-y-1 w-24">
            <div className="h-1.5 bg-[var(--surface-raised)] rounded-full overflow-hidden">
              <div className="h-full bg-[var(--primary)] rounded-full"
                style={{ width: `${percent}%` }} />
            </div>
            <span className="text-xs text-[var(--text-muted)]">{percent}% built</span>
          </div>
        ) : <span className="text-xs text-[var(--text-muted)]">Not provided</span>;
      }
    },
    ...allAmenities.map(amenity => ({
      label: stripAmenityPrefix(amenity),
      render: (p: Project) => (p.amenities || []).includes(amenity)
        ? <span className="inline-flex items-center gap-1 text-xs text-[var(--success)]">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Yes
          </span>
        : <span className="text-xs text-[var(--text-muted)]">
            Not listed<span className="sr-only"> for {p.name}</span>
          </span>,
    })),
  ];

  const differs = (row: Row) => {
    if (!row.key) return false;
    const values = projects.map(row.key).filter(v => v !== null);
    return new Set(values).size > 1;
  };

  const freeRows = isGuest ? rows.slice(0, GUEST_LIMITS.compare.visibleRows) : rows;
  const lockedRows = isGuest ? rows.slice(GUEST_LIMITS.compare.visibleRows) : [];

  const viewDetailsLink = (p: Project) => {
    if (isGuest) {
      return (
        <button
          onClick={() => toast('Sign up to view full project details', {
            action: { label: 'Get Started', onClick: () => router.push('/onboarding') }
          })}
          className="inline-block text-xs font-black text-[var(--primary-strong)]"
        >
          View Details →
        </button>
      );
    }
    return (
      <Link href={`/projects/${p.slug}`} className="inline-block text-xs font-black text-[var(--primary-strong)]">
        View Details →
      </Link>
    );
  };

  const removeButton = (p: Project) => (
    <button
      onClick={() => removeProject(p.id)}
      aria-label={`Remove ${p.name} from comparison`}
      className="mx-auto flex min-h-6 items-center gap-1 rounded-full px-2 text-xs font-bold text-[var(--text-muted)] hover:bg-[var(--danger-light)] hover:text-[var(--danger)] transition-colors"
    >
      <X className="h-3 w-3" aria-hidden="true" /> Remove
    </button>
  );

  const rowHeading = (row: Row, isDifferent: boolean) => (
    <>
      {row.label}
      {isDifferent && (
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-black normal-case tracking-normal text-[var(--primary-strong)]">
          Differs
        </span>
      )}
    </>
  );

  return (
    <div className="min-h-screen bg-[var(--background)] pb-40">
      {pageHero}
      {/* Header */}
      <div className="bg-white border-b border-[var(--border)] sticky top-16 z-30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-4">
          <Link href="/explore" aria-label="Back to Explore"
            className="p-2 hover:bg-[var(--surface-raised)] rounded-[var(--radius-xs)] transition-colors">
            <ArrowLeft className="w-5 h-5 text-[var(--text-secondary)]" />
          </Link>
          <h2 className="font-black text-[var(--text-primary)] text-lg flex-1"
            style={{ fontFamily: 'var(--font-display)' }}>
            Comparing {projects.length} Project{projects.length !== 1 ? 's' : ''}
          </h2>
          <Link href="/explore"
            className="text-xs font-bold text-[var(--primary-strong)] flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Add More
          </Link>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
        {/* ── Mobile: row-first stacked sections (no horizontal scroll) ── */}
        <div className="md:hidden space-y-3">
          <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">Projects</h3>
            <ul className="mt-3 divide-y divide-[var(--border)]">
              {projects.map(p => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 truncate text-sm font-semibold text-[var(--text-primary)]">{p.name}</span>
                  {removeButton(p)}
                </li>
              ))}
            </ul>
          </section>

          {freeRows.map((row, i) => {
            const isDifferent = differs(row);
            return (
              <section
                key={`${row.label}-${i}`}
                aria-labelledby={`compare-row-${i}`}
                className={`rounded-[var(--radius)] border border-[var(--border)] p-4 ${
                  isDifferent ? 'bg-[var(--primary-glow)]' : 'bg-[var(--surface)]'
                }`}
              >
                <h3 id={`compare-row-${i}`} className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                  {rowHeading(row, isDifferent)}
                </h3>
                <ul className="mt-3 divide-y divide-[var(--border)]">
                  {projects.map(p => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0 truncate text-sm font-semibold text-[var(--text-primary)]">{p.name}</span>
                      <div className="shrink-0 text-sm">{row.render(p)}</div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}

          {lockedRows.length > 0 && (
            <GuestGate
              isGuest={true}
              label={`${lockedRows.length} more comparison rows — sign up to unlock`}
              blur={true}
            >
              <div className="space-y-3">
                {lockedRows.map((row, i) => {
                  const isDifferent = differs(row);
                  return (
                    <section
                      key={`${row.label}-${i}`}
                      aria-labelledby={`compare-locked-row-${i}`}
                      className={`rounded-[var(--radius)] border border-[var(--border)] p-4 ${
                        isDifferent ? 'bg-[var(--primary-glow)]' : 'bg-[var(--surface)]'
                      }`}
                    >
                      <h3 id={`compare-locked-row-${i}`} className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                        {rowHeading(row, isDifferent)}
                      </h3>
                      <ul className="mt-3 divide-y divide-[var(--border)]">
                        {projects.map(p => (
                          <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                            <span className="min-w-0 truncate text-sm font-semibold text-[var(--text-primary)]">{p.name}</span>
                            <div className="shrink-0 text-sm">{row.render(p)}</div>
                          </li>
                        ))}
                      </ul>
                    </section>
                  );
                })}
              </div>
            </GuestGate>
          )}
        </div>

        {/* ── md+: comparison table ── */}
        <div className="hidden md:block">
          {projects.length > 2 && (
            <p className="flex items-center justify-center gap-1 text-xs font-bold text-[var(--text-muted)] mb-2">
              <ChevronLeft className="w-3 h-3" /> Swipe to compare all {projects.length} <ChevronRight className="w-3 h-3" />
            </p>
          )}

          <div className="relative">
            {canScrollLeft && (
              <button
                onClick={() => scrollByAmount(-240)}
                aria-label="Scroll left"
                className="hidden sm:flex absolute -left-3 top-1/2 -translate-y-1/2 z-20 items-center justify-center
                  w-8 h-8 rounded-full bg-white border border-[var(--border)] shadow-[var(--shadow-sm)]
                  hover:bg-[var(--surface-raised)] transition-colors"
              >
                <ChevronLeft className="w-4 h-4 text-[var(--text-secondary)]" />
              </button>
            )}
            {canScrollRight && (
              <button
                onClick={() => scrollByAmount(240)}
                aria-label="Scroll right"
                className="hidden sm:flex absolute -right-3 top-1/2 -translate-y-1/2 z-20 items-center justify-center
                  w-8 h-8 rounded-full bg-white border border-[var(--border)] shadow-[var(--shadow-sm)]
                  hover:bg-[var(--surface-raised)] transition-colors"
              >
                <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" />
              </button>
            )}

            <div
              ref={scrollRef}
              onScroll={updateScrollButtons}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUpOrLeave}
              onMouseLeave={handleMouseUpOrLeave}
              style={{ WebkitOverflowScrolling: 'touch' }}
              className="overflow-x-auto pb-2 select-none cursor-grab active:cursor-grabbing
                [&::-webkit-scrollbar]:h-2.5
                [&::-webkit-scrollbar-track]:bg-[var(--surface-raised)]
                [&::-webkit-scrollbar-track]:rounded-full
                [&::-webkit-scrollbar-thumb]:bg-[var(--border-strong)]
                [&::-webkit-scrollbar-thumb]:rounded-full"
            >
              <table
                className="border-collapse table-fixed"
                style={{ minWidth: `${projects.length * 240 + 160}px` }}
              >
                <thead>
                  <tr>
                    <th className="w-32 sm:w-40 min-w-[128px] sm:min-w-[160px] max-w-[128px] sm:max-w-[160px] p-2 sm:p-3 text-left text-xs font-black text-[var(--text-muted)]
                      uppercase tracking-wider bg-[var(--surface-raised)] border border-[var(--border)]
                      sticky left-0 z-10">
                      Feature
                    </th>
                    {projects.map(p => (
                      <th key={p.id} className="w-[200px] sm:w-[240px] min-w-[200px] sm:min-w-[240px] max-w-[200px] sm:max-w-[240px] p-2 sm:p-3 bg-white border border-[var(--border)] relative align-top">
                        <div className="space-y-2 text-center">
                          {p.images?.[0] && (
                            <div className="relative w-full h-24 sm:h-28 overflow-hidden rounded-[var(--radius-xs)] bg-[var(--surface-raised)]">
                              <Image
                                src={p.images[0]}
                                alt={p.name}
                                fill
                                draggable={false}
                                className="object-cover rounded-[var(--radius-xs)] pointer-events-none"
                                sizes="(min-width: 640px) 240px, 200px"
                              />
                            </div>
                          )}
                          <p className="font-bold text-xs sm:text-sm text-[var(--text-primary)] line-clamp-2 min-h-[2.5rem] flex items-center justify-center">{p.name}</p>
                          <p className="text-xs text-[var(--text-muted)] truncate">{p.location}</p>
                          {viewDetailsLink(p)}
                          {removeButton(p)}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {freeRows.map((row, i) => {
                    const isDifferent = differs(row);
                    const rowBg = isDifferent ? 'bg-[var(--primary-glow)]' : i % 2 === 0 ? 'bg-white' : 'bg-[#FAFAF8]';
                    return (
                      <tr key={`${row.label}-${i}`} className={rowBg}>
                        <td className={`p-2 sm:p-3 text-xs font-bold text-[var(--text-muted)] border border-[var(--border)]
                          uppercase tracking-wider sticky left-0 z-10 ${rowBg}`}>
                          <span className="flex items-center gap-1.5">
                            {rowHeading(row, isDifferent)}
                          </span>
                        </td>
                        {projects.map(p => (
                          <td key={p.id} className="w-[200px] sm:w-[240px] min-w-[200px] sm:min-w-[240px] max-w-[200px] sm:max-w-[240px] p-2 sm:p-3 text-center border border-[var(--border)] align-middle">
                            <div className="flex items-center justify-center">{row.render(p)}</div>
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                  {lockedRows.length > 0 && (
                    <tr>
                      <td colSpan={projects.length + 1} className="p-0">
                        <GuestGate
                          isGuest={true}
                          label={`${lockedRows.length} more comparison rows — sign up to unlock`}
                          blur={true}
                        >
                          <table className="w-full border-collapse table-fixed pointer-events-none">
                            <tbody>
                              {lockedRows.map((row, i) => {
                                const isDifferent = differs(row);
                                const rowBg = isDifferent ? 'bg-[var(--primary-glow)]' : i % 2 === 0 ? 'bg-white' : 'bg-[#FAFAF8]';
                                return (
                                  <tr key={`${row.label}-${i}`} className={rowBg}>
                                    <td className={`p-2 sm:p-3 text-xs font-bold text-[var(--text-muted)] border border-[var(--border)]
                                      w-32 sm:w-40 min-w-[128px] sm:min-w-[160px] max-w-[128px] sm:max-w-[160px] uppercase tracking-wider whitespace-nowrap ${rowBg}`}>
                                      <span className="flex items-center gap-1.5">
                                        {rowHeading(row, isDifferent)}
                                      </span>
                                    </td>
                                    {projects.map(p => (
                                      <td key={p.id} className="w-[200px] sm:w-[240px] min-w-[200px] sm:min-w-[240px] max-w-[200px] sm:max-w-[240px] p-2 sm:p-3 text-center border border-[var(--border)] align-middle">
                                        <div className="flex items-center justify-center">{row.render(p)}</div>
                                      </td>
                                    ))}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </GuestGate>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ComparePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[var(--primary)]" />
      </div>
    }>
      <CompareContent />
    </Suspense>
  );
}
