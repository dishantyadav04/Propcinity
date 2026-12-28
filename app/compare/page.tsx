'use client';

import { Fragment, useEffect, useState, useMemo, useRef, Suspense } from "react";
import Image from "next/image";
import { useSearchParams, useRouter } from "next/navigation";
import { Project, UnitConfig, ManualNearbyLocation } from "@/types/project";
import { UserIntent } from "@/types/user";
import { calculateEMI, formatINR } from "@/lib/finance-calculations";
import { ltvForPrice } from "@/lib/cost-of-ownership";
import { financeRowsFor, type CompareFinanceSummary } from "@/lib/compare-finance";
import type { FundingVerdict, RiskLevel } from "@/lib/finance-engine";
import { useFinanceProfile } from "@/hooks/useFinanceProfile";
import FinanceProfileForm from "@/components/finance/FinanceProfileForm";
import { getRepresentativeUnit } from "@/lib/matched-units";
import { formatPossession, matchesPreference, scoreMatchedUnit } from "@/lib/match-score";
import { evaluateProjectFit } from "@/lib/fit-checks";
import { isLocationMatch } from "@/services/fit-analysis";
import { formatDistance, parseDistanceM } from "@/lib/distance";
import { stripAmenityPrefix } from "@/lib/amenity-icons";
import { CheckCircle2, HelpCircle, XCircle, ArrowLeft, Plus, Loader2, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, X, Scale, MapPin, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { useGuestMode } from "@/hooks/useGuestMode";
import { GUEST_LIMITS } from "@/lib/guest-config";
import GuestGate from "@/components/ui/GuestGate";
import { storage, STORAGE_KEYS } from "@/lib/storage";
import { projectsCache } from "@/lib/projects-client-cache";
import { INTENT_EVENT } from "@/lib/cloud-sync";
import ShareComparisonButton from "@/components/property/ShareComparisonButton";
import AskAIModal from "@/components/ai/AskAIModal";
import { safeInternalPath } from "@/lib/safe-redirect";
import { clampScrollLeft } from "@/lib/scroll-strip";

type Row = {
  label: string;
  render: (p: Project) => React.ReactNode;
  /** Optional single full-width cell rendered across all project columns (e.g. profile prompt). */
  fullRow?: React.ReactNode;
  /** Comparable value used to flag rows where projects differ. Return null when there is no data. */
  key?: (p: Project) => string | number | null;
  /** Section this row belongs to. A header row is drawn when the section changes. */
  section?: string;
  /** Hide the row entirely when `key` is null for every compared project. */
  optional?: boolean;
  /** Mark the lowest ('min') or highest ('max') numeric `key` as "Best". */
  best?: 'min' | 'max';
  /** Set false to use `key` only for the empty check (never show "Differs"). */
  diff?: boolean;
  /** Default text color of the value, so the "best" highlight can override it. */
  tone?: 'primary' | 'muted';
};

const section = (title: string, list: Row[]): Row[] => list.map(r => ({ ...r, section: title }));

function ProjectAvatar({ project, size }: { project: Project; size: number }) {
  const src = project.images?.[0];
  return (
    <span
      className="relative block shrink-0 overflow-hidden rounded-[var(--radius-xs)] bg-[var(--primary-light)]"
      style={{ width: size, height: size }}
    >
      {src ? (
        <Image src={src} alt="" fill sizes={`${size}px`} draggable={false} className="object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-base font-bold text-[var(--primary-strong)]">
          {project.name.charAt(0)}
        </span>
      )}
    </span>
  );
}

// ── Small cell helpers ───────────────────────────────────────
const muted = (text: string) => <span className="text-xs text-[var(--text-muted)]">{text}</span>;

const yes = (text = 'Yes') => (
  <span className="inline-flex items-center gap-1 text-xs text-[var(--success)]">
    <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> {text}
  </span>
);

const no = (text = 'No') => (
  <span className="inline-flex items-center gap-1 text-xs text-[var(--danger)]">
    <XCircle className="w-4 h-4" aria-hidden="true" /> {text}
  </span>
);

// ── Data helpers (pure) ──────────────────────────────────────
const unitsOf = (p: Project): UnitConfig[] => p.unitConfigs ?? [];

function minMax(nums: number[]): [number, number] | null {
  const clean = nums.filter(n => Number.isFinite(n) && n > 0);
  return clean.length ? [Math.min(...clean), Math.max(...clean)] : null;
}

function monthYear(value?: string | null): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

const avgPricePerSqft = (p: Project): number | null => {
  const vals = unitsOf(p)
    .map(u => (u.pricePerSqFt > 0 ? u.pricePerSqFt : u.area > 0 ? u.price / u.area : 0))
    .filter(v => v > 0);
  return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
};

// Same defaults as the cost panel on the project page: RBI LTV tiers, 8.5%, 20 years.
const EMI_RATE = 8.5;
const EMI_MONTHS = 240;

const CONSTRUCTION_STATUS_LABELS: Record<string, string> = {
  pre_launch: 'Pre-launch',
  new_launch: 'New launch',
  under_construction: 'Under construction',
  ready_to_move: 'Ready to move',
};

/** "700m" / "1.2 km" -> metres, or null when unparseable. */
function nearest(p: Project, category: ManualNearbyLocation['category']) {
  let best: { name: string; distance: string; meters: number } | null = null;
  for (const loc of p.nearbyLocations ?? []) {
    if (loc.category !== category) continue;
    const meters = parseDistanceM(loc.distance);
    if (meters === null) continue;
    if (!best || meters < best.meters) best = { name: loc.name, distance: loc.distance, meters };
  }
  return best;
}

const NEARBY_ROWS: { category: ManualNearbyLocation['category']; label: string }[] = [
  { category: 'metro', label: 'Nearest Metro' },
  { category: 'school', label: 'Nearest School' },
  { category: 'hospital', label: 'Nearest Hospital' },
  { category: 'mall', label: 'Nearest Mall' },
  { category: 'it_park', label: 'Nearest IT Park' },
  { category: 'supermarket', label: 'Nearest Supermarket' },
];

const VERDICT_BADGE_TONE: Record<FundingVerdict, string> = {
  ready: 'border-green-200 bg-green-50 text-green-800',
  tight: 'border-amber-200 bg-amber-50 text-amber-800',
  short: 'border-red-200 bg-red-50 text-red-800',
  not_eligible: 'border-red-200 bg-red-50 text-red-800',
};

const RISK_BADGE_TONE: Record<RiskLevel, string> = {
  clear: 'border-green-200 bg-green-50 text-green-800',
  caution: 'border-amber-200 bg-amber-50 text-amber-800',
  blocked: 'border-red-200 bg-red-50 text-red-800',
  unknown: 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]',
};

const triState = (value: boolean | undefined) => (value === undefined ? null : Number(value));

function CompareContent() {
  const router = useRouter();
  const { isGuest: isGuestRaw, isChecking } = useGuestMode();
  const isGuest = !isChecking && isGuestRaw;
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const searchParams = useSearchParams();
  const idsParam = searchParams?.get('ids');
  const [diffOnly, setDiffOnly] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [financeFormOpen, setFinanceFormOpen] = useState(false);
  const {
    finance,
    update: updateFinance,
    saveToAccount,
    setSaveToAccount,
    ready: financeReady,
  } = useFinanceProfile();
  // Stable timestamp for date comparisons, captured once instead of calling Date.now() during render.
  const [nowMs] = useState(() => Date.now());
  const nowDate = useMemo(() => new Date(nowMs), [nowMs]);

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

    // A shared link is public input: keep only valid UUIDs, at most 4.
    const ids = (idsParam ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s))
      .slice(0, 4);

    if (ids.length > 0) {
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
    const el = scrollRef.current;
    if (!el) return;
    const nextLeft = clampScrollLeft(el.scrollLeft + amount, el.scrollWidth, el.clientWidth);
    el.scrollTo({ left: nextLeft, behavior: 'smooth' });
  };

  const removeProject = (id: string) => {
    const stored = storage.get<Project[]>(STORAGE_KEYS.COMPARE_ITEMS, []);
    const removed = stored.find(p => p.id === id);
    storage.set(STORAGE_KEYS.COMPARE_ITEMS, stored.filter(p => p.id !== id));
    setProjects(prev => prev.filter(p => p.id !== id));
    window.dispatchEvent(new Event('compareUpdated'));
    toast(removed ? `Removed ${removed.name} from compare` : 'Removed from compare', {
      duration: 6000,
      action: removed ? {
        label: 'Undo',
        onClick: () => {
          const cur = storage.get<Project[]>(STORAGE_KEYS.COMPARE_ITEMS, []);
          if (cur.length < 4 && !cur.some(p => p.id === removed.id)) {
            const restored = [...cur, removed];
            storage.set(STORAGE_KEYS.COMPARE_ITEMS, restored);
            setProjects(restored);
            window.dispatchEvent(new Event('compareUpdated'));
          }
        },
      } : undefined,
    });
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
    if ((e.target as HTMLElement).closest('input, select, textarea, button, a, label')) return;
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

  const financeByProject = useMemo(() => {
    const map = new Map<string, CompareFinanceSummary>();
    for (const p of projects) {
      map.set(p.id, financeRowsFor(p, finance, nowDate, intent));
    }
    return map;
  }, [projects, finance, nowDate, intent]);

  const pageHero = (
    <div className="sr-only border-b border-[var(--border)] bg-[var(--surface)] md:not-sr-only">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <h1
          className="max-w-2xl text-2xl font-bold leading-[1.15] tracking-tight text-[var(--text-primary)] sm:text-3xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Compare properties side by side
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Inspect shortlisted projects on brief fit checks, all-in pricing, home loan estimates, MahaRERA verification, construction progress, and amenities in one structured ledger.
        </p>
      </div>
    </div>
  );

  if (isLoading) return (
    <div className="min-h-screen flex items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-[var(--primary-strong)]" />
    </div>
  );

  if (projects.length === 0) return (
    <div className="min-h-screen bg-[var(--background)]">
      {pageHero}
      <div className="mx-auto max-w-md px-4 py-20">
        <div className="flex flex-col items-center justify-center gap-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] text-[var(--text-primary)]">
            <Scale className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2
              className="text-xl font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              No projects selected yet
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Add up to 4 projects from Explore or any project page to compare them side by side.
            </p>
          </div>
          <Link
            href="/explore"
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AE2E00]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Browse Projects
          </Link>
        </div>
      </div>
    </div>
  );

  const selectedBhks = intent?.bhkType?.length ? intent.bhkType : [];
  const hasIntent = !!intent;

  const fitByProject = new Map(
    projects.map((p) => [
      p.id,
      evaluateProjectFit(p, intent, { now: nowDate, finance: financeReady ? finance : null }),
    ]),
  );

  const renderFitCell = (p: Project, key: 'budget' | 'location' | 'timeline') => {
    const check = fitByProject.get(p.id)?.checks.find((c) => c.key === key);
    if (!check) return muted('Not set in brief');
    if (check.status === 'fits') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--success)]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{check.text}</span>
        </span>
      );
    }
    if (check.status === 'does_not_fit') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--danger)]">
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{check.text}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)]">
        <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{check.text}</span>
      </span>
    );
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
          <p className="font-bold text-[var(--primary-strong)] text-sm">{formatINR(unit.price)}</p>
          <p className="text-xs text-[var(--text-muted)]">{unit.area} sqft</p>
          <p className={`text-xs font-bold ${budgetColor}`}>{budgetLabel}</p>
        </div>
      );
    },
  }));

  // ── Derived values used by several rows ──
  const startingEmi = (p: Project): number | null => {
    const price = priceFrom(p);
    return price ? calculateEMI(Math.round(price * ltvForPrice(price)), EMI_RATE, EMI_MONTHS) : null;
  };

  const rows: Row[] = [
    // ── Brief Fit Checks (plain facts only — zero percentages or scores) ──
    ...section('Brief fit checks', [
      ...(!hasIntent ? [{
        label: 'Buyer brief',
        fullRow: (
          <div className="flex flex-wrap items-center justify-between gap-2 py-1 text-xs text-[var(--text-secondary)]">
            <span>Set your brief to check budget, preferred area, BHK availability, and possession date across these projects.</span>
            <Link href="/brief" className="font-semibold text-[var(--primary-strong)] hover:underline">
              Set your brief to check fit
            </Link>
          </div>
        ),
        render: () => muted('Set your brief to check fit'),
      }] : [
        ...((intent?.budget?.max || intent?.budget?.min || intent?.budget?.isOpenMax) ? [{
          label: 'Budget fit',
          key: (p: Project) => fitByProject.get(p.id)?.checks.find((c) => c.key === 'budget')?.text ?? null,
          render: (p: Project) => renderFitCell(p, 'budget'),
        }] : []),
        ...(intent?.subLocations?.length ? [{
          label: 'Preferred area',
          key: (p: Project) => (intent && isLocationMatch(p, intent) ? 1 : 0),
          render: (p: Project) => renderFitCell(p, 'location'),
        }] : []),
        ...(intent?.timeline ? [{
          label: 'Possession target',
          key: (p: Project) => fitByProject.get(p.id)?.checks.find((c) => c.key === 'timeline')?.text ?? null,
          render: (p: Project) => renderFitCell(p, 'timeline'),
        }] : []),
        ...bhkRows,
        ...(intent?.preferences?.length ? [{
          label: 'Your preferences',
          key: (p: Project) => intent!.preferences.filter(pref => matchesPreference(p, pref)).length,
          render: (p: Project) => (
            <div className="flex flex-wrap gap-1 justify-center max-w-[180px]">
              {intent!.preferences.map(pref => {
                const matched = matchesPreference(p, pref);
                return (
                  <span key={pref} className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${matched
                      ? 'bg-[var(--success)]/10 text-[var(--success)]'
                      : 'bg-[var(--surface-raised)] text-[var(--text-muted)]'
                    }`}>
                    {stripAmenityPrefix(pref)}
                    <span className="sr-only">{matched ? ' — fits' : ' — not listed'}</span>
                  </span>
                );
              })}
            </div>
          ),
        }] : []),
      ]),
    ]),

    // ── Key facts (first 4 rows = what guests can see) ──
    ...section('Key facts', [
      ...(!selectedBhks.length ? [{
        label: 'Price From',
        key: priceFrom,
        best: 'min' as const,
        tone: 'primary' as const,
        render: (p: Project) => {
          const price = priceFrom(p);
          return price === null
            ? <span className="text-xs text-[var(--text-muted)]">Not listed</span>
            : <span className="font-bold">{formatINR(price)}</span>;
        },
      }, {
        label: 'Config',
        render: (p: Project) => (
          <span className="text-xs text-[var(--text-secondary)]">
            {Array.from(new Set((p.unitConfigs || []).map(u => u.type || 'Unit'))).join(', ') || 'Not listed'}
          </span>
        ),
      }] : []),
      {
        label: 'Builder',
        key: (p: Project) => p.builderName || null,
        render: (p: Project) => <span className="text-sm font-semibold">{p.builderName || 'Not listed'}</span>,
      },
      {
        label: 'RERA Status',
        key: (p: Project) => p.reraStatus ?? null,
        render: (p: Project) => {
          if (p.reraStatus === 'registered') return yes('Registered');
          if (p.reraStatus === 'expired') return no('Expired');
          if (p.reraStatus === 'pending') return <span className="text-xs text-amber-600 font-bold">Pending</span>;
          if (p.reraStatus === 'not_registered') return no('Not registered');
          return muted('Not provided');
        },
      },
    ]),

    // ── Pricing & size ──
    ...section('Pricing & size', [
      {
        label: 'Price Range',
        optional: true,
        key: (p: Project) => {
          const r = minMax(unitsOf(p).map(u => u.price));
          return r ? `${r[0]}-${r[1]}` : null;
        },
        render: (p: Project) => {
          const r = minMax(unitsOf(p).map(u => u.price));
          if (!r) return muted('Not listed');
          return (
            <span className="text-sm font-bold">
              {r[0] === r[1] ? formatINR(r[0]) : `${formatINR(r[0])} – ${formatINR(r[1])}`}
            </span>
          );
        },
      },
      {
        label: 'Price / sq ft',
        optional: true,
        best: 'min',
        key: avgPricePerSqft,
        render: (p: Project) => {
          const v = avgPricePerSqft(p);
          return v === null ? muted('Not listed') : <span className="text-sm font-bold">₹{v.toLocaleString('en-IN')}</span>;
        },
      },
      {
        label: 'Carpet Area',
        optional: true,
        key: (p: Project) => {
          const r = minMax(unitsOf(p).map(u => u.area));
          return r ? `${r[0]}-${r[1]}` : null;
        },
        render: (p: Project) => {
          const r = minMax(unitsOf(p).map(u => u.area));
          if (!r) return muted('Not listed');
          return <span className="text-sm font-bold">{r[0] === r[1] ? `${r[0]} sqft` : `${r[0]} – ${r[1]} sqft`}</span>;
        },
      },
      {
        label: 'Min. Down Payment',
        optional: true,
        best: 'min',
        key: (p: Project) => {
          const vals = unitsOf(p).map(u => u.minDownpayment ?? 0).filter(v => v > 0);
          return vals.length ? Math.min(...vals) : null;
        },
        render: (p: Project) => {
          const vals = unitsOf(p).map(u => u.minDownpayment ?? 0).filter(v => v > 0);
          return vals.length ? <span className="text-sm font-bold">{formatINR(Math.min(...vals))}</span> : muted('Not listed');
        },
      },
      {
        label: 'Parking',
        optional: true,
        best: 'max',
        key: (p: Project) => {
          const vals = unitsOf(p).map(u => u.parking ?? 0).filter(v => v > 0);
          return vals.length ? Math.max(...vals) : null;
        },
        render: (p: Project) => {
          const vals = unitsOf(p).map(u => u.parking ?? 0).filter(v => v > 0);
          return vals.length ? <span className="text-sm font-bold">Up to {Math.max(...vals)} per unit</span> : muted('Not listed');
        },
      },
      {
        label: 'Est. EMI / month',
        optional: true,
        best: 'min',
        key: startingEmi,
        render: (p: Project) => {
          const price = priceFrom(p);
          const emi = startingEmi(p);
          if (price === null || emi === null) return muted('Not listed');
          return (
            <div className="space-y-0.5">
              <p className="text-sm font-bold">{formatINR(emi)}/mo</p>
              <p className="text-xs text-[var(--text-muted)]">
                on starting price, {Math.round(ltvForPrice(price) * 100)}% loan, 8.5%, 20 yrs
              </p>
            </div>
          );
        },
      },
    ]),

    // ── Your finances (personal rows below Est. EMI / month) ──
    ...section('Your finances', financeReady ? [
      {
        label: 'Loan you can get',
        best: 'max' as const,
        key: (p: Project) => financeByProject.get(p.id)?.eligibleLoan ?? null,
        render: (p: Project) => {
          const val = financeByProject.get(p.id)?.eligibleLoan;
          return val != null ? <span className="text-sm font-bold">{formatINR(val)}</span> : muted('Not listed');
        },
      },
      {
        label: 'Monthly EMI (your inputs)',
        best: 'min' as const,
        key: (p: Project) => financeByProject.get(p.id)?.monthlyEmi ?? null,
        render: (p: Project) => {
          const val = financeByProject.get(p.id)?.monthlyEmi;
          if (val == null) return muted('Not listed');
          return (
            <div className="space-y-0.5">
              <p className="text-sm font-bold">{formatINR(val)}/mo</p>
              <p className="text-xs text-[var(--text-muted)]">{finance.ratePct}%, {finance.tenureYears} yrs</p>
            </div>
          );
        },
      },
      {
        label: 'Cash needed from you',
        best: 'min' as const,
        key: (p: Project) => financeByProject.get(p.id)?.cashNeeded ?? null,
        render: (p: Project) => {
          const val = financeByProject.get(p.id)?.cashNeeded;
          return val != null ? <span className="text-sm font-bold">{formatINR(val)}</span> : muted('Not listed');
        },
      },
      {
        label: 'Fits your finances',
        best: 'max' as const,
        key: (p: Project) => financeByProject.get(p.id)?.verdictRank ?? null,
        render: (p: Project) => {
          const summary = financeByProject.get(p.id);
          if (!summary?.verdict || !summary.verdictLabel) return muted('Not listed');
          return (
            <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold ${VERDICT_BADGE_TONE[summary.verdict]}`}>
              {summary.verdictLabel}
            </span>
          );
        },
      },
      {
        label: 'Loan risk',
        key: (p: Project) => financeByProject.get(p.id)?.riskLevel ?? null,
        render: (p: Project) => {
          const summary = financeByProject.get(p.id);
          if (!summary) return muted('Unknown');
          return (
            <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold ${RISK_BADGE_TONE[summary.riskLevel]}`}>
              {summary.riskLabel}
            </span>
          );
        },
      },
    ] : [
      {
        label: 'Personal affordability',
        render: () => muted('Add your income and age'),
        fullRow: (
          <div className="space-y-3 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Add your income and age to compare what you can afford
              </p>
              <button
                type="button"
                onClick={() => setFinanceFormOpen((prev) => !prev)}
                aria-expanded={financeFormOpen}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--primary)]/30 bg-[var(--primary-light)] px-3 py-1 text-xs font-bold text-[var(--primary-strong)] hover:bg-[var(--primary)] hover:text-white transition-colors"
              >
                {financeFormOpen ? 'Hide form' : 'Enter your finances'}
                {financeFormOpen ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>
            </div>
            {financeFormOpen && (
              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-white p-4">
                <FinanceProfileForm
                  finance={finance}
                  onChange={updateFinance}
                  showAccountSync={!isGuest}
                  saveToAccount={saveToAccount}
                  onSaveToAccountChange={setSaveToAccount}
                />
              </div>
            )}
          </div>
        ),
      },
    ]),

    // ── Project specs ──
    ...section('Project specs', [
      {
        label: 'Land Parcel',
        optional: true,
        key: (p: Project) => p.landParcelAcres ?? null,
        render: (p: Project) =>
          typeof p.landParcelAcres === 'number'
            ? <span className="text-sm font-bold">{p.landParcelAcres} acres</span>
            : muted('Not listed'),
      },
      {
        label: 'Towers',
        optional: true,
        key: (p: Project) => p.totalTowers ?? null,
        render: (p: Project) =>
          typeof p.totalTowers === 'number' ? <span className="text-sm font-bold">{p.totalTowers}</span> : muted('Not listed'),
      },
      {
        label: 'Floors per Tower',
        optional: true,
        key: (p: Project) => p.floorsPerTower || null,
        render: (p: Project) =>
          p.floorsPerTower ? <span className="text-sm font-bold">{p.floorsPerTower}</span> : muted('Not listed'),
      },
    ]),

    // ── Status & timeline ──
    ...section('Status & timeline', [
      {
        label: 'Construction Stage',
        key: (p: Project) => p.constructionStatus ?? null,
        render: (p: Project) => (
          <span className="text-xs font-semibold">
            {CONSTRUCTION_STATUS_LABELS[p.constructionStatus] ?? 'Not provided'}
          </span>
        ),
      },
      {
        label: 'Construction',
        best: 'max',
        tone: 'muted' as const,
        key: (p: Project) => p.constructionPercent ?? null,
        render: (p: Project) => {
          const percent = p.constructionPercent;
          return typeof percent === 'number' ? (
            <div className="space-y-1 w-24">
              <div className="h-1.5 bg-[var(--surface-raised)] rounded-full overflow-hidden">
                <div className="h-full bg-[var(--primary)] rounded-full" style={{ width: `${percent}%` }} />
              </div>
              <span className="text-xs font-bold">{percent}% built</span>
            </div>
          ) : <span className="text-xs text-[var(--text-muted)]">Not provided</span>;
        },
      },
      {
        label: 'Possession',
        key: (p: Project) => {
          const label = formatPossession(p);
          return label === 'Not provided' ? null : label;
        },
        render: (p: Project) => <span className="text-xs">{formatPossession(p)}</span>,
      },
      {
        label: 'RERA Possession',
        optional: true,
        key: (p: Project) => monthYear(p.reraPossessionDate),
        render: (p: Project) => {
          const v = monthYear(p.reraPossessionDate);
          return v ? <span className="text-xs">{v}</span> : muted('Not listed');
        },
      },
    ]),

    // ── Legal & RERA ──
    ...section('Legal & RERA', [
      {
        label: 'RERA ID',
        optional: true,
        diff: false,
        key: (p: Project) => {
          const ids = p.reraRegistrations?.length ? p.reraRegistrations.map(r => r.reraId) : p.reraId ? [p.reraId] : [];
          return ids.length ? ids.join(', ') : null;
        },
        render: (p: Project) => {
          const ids = p.reraRegistrations?.length ? p.reraRegistrations.map(r => r.reraId) : p.reraId ? [p.reraId] : [];
          return ids.length
            ? <span className="break-all text-xs font-semibold text-[var(--text-secondary)]">{ids.join(', ')}</span>
            : muted('Not provided');
        },
      },
      {
        label: 'RERA Valid Until',
        optional: true,
        diff: false,
        key: (p: Project) => monthYear(p.reraExpiry),
        render: (p: Project) => {
          const v = monthYear(p.reraExpiry);
          if (!v) return muted('Not listed');
          const expired = p.reraExpiry ? new Date(p.reraExpiry).getTime() < nowMs : false;
          return expired ? no(`${v} (expired)`) : <span className="text-xs">{v}</span>;
        },
      },
      {
        label: 'Litigation',
        key: (p: Project) => Number(p.litigation),
        render: (p: Project) => (p.litigation ? no('Yes') : yes('None')),
      },
      {
        label: 'Commencement Certificate',
        optional: true,
        key: (p: Project) => triState(p.commencementCertificate),
        render: (p: Project) =>
          p.commencementCertificate === undefined ? muted('Not provided') : p.commencementCertificate ? yes('Received') : no('Not received'),
      },
      {
        label: 'Occupancy Certificate',
        optional: true,
        key: (p: Project) => triState(p.occupancyCertificate),
        render: (p: Project) =>
          p.occupancyCertificate === undefined ? muted('Not provided') : p.occupancyCertificate ? yes('Received') : no('Not received'),
      },
    ]),

    // ── Builder overview ──
    ...section('Builder details', [
      {
        label: 'Builder Experience',
        optional: true,
        best: 'max',
        key: (p: Project) => p.builderYearsExperience ?? null,
        render: (p: Project) =>
          typeof p.builderYearsExperience === 'number'
            ? <span className="text-sm font-bold">{p.builderYearsExperience} yrs</span>
            : muted('Not listed'),
      },
      {
        label: 'Projects Delivered',
        optional: true,
        best: 'max',
        key: (p: Project) => p.builderCompletedProjects ?? null,
        render: (p: Project) =>
          typeof p.builderCompletedProjects === 'number'
            ? <span className="text-sm font-bold">{p.builderCompletedProjects}</span>
            : muted('Not listed'),
      },
    ]),

    // ── Location: nearest places ──
    ...section('Location', NEARBY_ROWS.map(({ category, label }): Row => ({
      label,
      optional: true,
      best: 'min',
      key: (p: Project) => nearest(p, category)?.meters ?? null,
      render: (p: Project) => {
        const n = nearest(p, category);
        if (!n) return muted('Not listed');
        return (
          <div className="min-w-0 space-y-0.5" title={`${n.distance} - ${n.name}`}>
            <p className="whitespace-nowrap text-sm font-bold tabular-nums">{formatDistance(n.meters)}</p>
            <p className="line-clamp-2 break-words text-xs leading-snug text-[var(--text-muted)]">{n.name}</p>
          </div>
        );
      },
    }))),

    // ── Financing ──
    ...section('Financing', [
      {
        label: 'Payment Plans',
        optional: true,
        key: (p: Project) => {
          const names = (p.paymentPlans ?? []).map(x => x.name);
          return names.length ? names.join(', ') : null;
        },
        render: (p: Project) => {
          const names = (p.paymentPlans ?? []).map(x => x.name);
          return names.length ? (
            <div className="flex flex-wrap justify-center gap-1 max-w-[200px]">
              {names.map(n => (
                <span key={n} className="rounded-full bg-[var(--surface-raised)] px-2 py-0.5 text-xs font-bold text-[var(--text-secondary)]">{n}</span>
              ))}
            </div>
          ) : muted('Not listed');
        },
      },
      {
        label: 'Bank Approvals',
        optional: true,
        key: (p: Project) => (p.bankApprovals?.length ? p.bankApprovals.length : null),
        render: (p: Project) => {
          const banks = (p.bankApprovals ?? []).map(b => b.bankName);
          return banks.length ? (
            <div className="space-y-0.5">
              <p className="text-sm font-bold">{banks.length} bank{banks.length !== 1 ? 's' : ''}</p>
              <p className="max-w-[200px] text-xs text-[var(--text-muted)]">
                {banks.slice(0, 3).join(', ')}{banks.length > 3 ? ` +${banks.length - 3}` : ''}
              </p>
            </div>
          ) : muted('Not listed');
        },
      },
    ]),

    // ── Amenities ──
    ...section('Amenities', [
      {
        label: 'Total Amenities',
        optional: true,
        best: 'max',
        key: (p: Project) => (p.amenities?.length ? p.amenities.length : null),
        render: (p: Project) => <span className="text-sm font-bold">{p.amenities?.length ?? 0}</span>,
      },
      ...allAmenities.map((amenity): Row => ({
        label: stripAmenityPrefix(amenity),
        key: (p: Project) => ((p.amenities || []).includes(amenity) ? 1 : 0),
        render: (p: Project) => (p.amenities || []).includes(amenity)
          ? yes()
          : (
            <span className="text-xs text-[var(--text-muted)]">
              Not listed<span className="sr-only"> for {p.name}</span>
            </span>
          ),
      })),
    ]),
  ];

  const differs = (row: Row) => {
    if (!row.key || row.diff === false) return false;
    const values = projects.map(row.key).filter(v => v !== null);
    return new Set(values).size > 1;
  };

  // Hide optional rows nobody has data for; optionally show only rows that differ.
  const visibleRows = rows.filter(row => {
    if (row.optional && projects.every(p => row.key?.(p) == null)) return false;
    if (diffOnly && !differs(row)) return false;
    return true;
  });

  // Guest gating is unchanged: the first N rows are free, the rest is blurred.
  const freeRows = isGuest ? visibleRows.slice(0, GUEST_LIMITS.compare.visibleRows) : visibleRows;
  const lockedRows = isGuest ? visibleRows.slice(GUEST_LIMITS.compare.visibleRows) : [];

  /** True when this row starts a new section (draw a section header before it). */
  const showSection = (list: Row[], i: number, prev?: Row) =>
    !!list[i].section && list[i].section !== (i > 0 ? list[i - 1].section : prev?.section);

  /** True when this project has the best (lowest/highest) numeric value in the row. */
  const isBest = (row: Row, p: Project) => {
    if (!row.best || !row.key || projects.length < 2) return false;
    const vals = projects.map(row.key).filter((v): v is number => typeof v === 'number');
    if (new Set(vals).size < 2) return false;
    const target = row.best === 'min' ? Math.min(...vals) : Math.max(...vals);
    return row.key(p) === target;
  };

  // Best value = green text + trend arrow (down = lowest, up = highest). No pill/button.
  const renderCell = (row: Row, p: Project, align: 'center' | 'end' = 'center') => {
    const best = isBest(row, p);
    const tone = best
      ? 'text-[var(--success)]'
      : row.tone === 'primary'
        ? 'text-[var(--primary-strong)]'
        : row.tone === 'muted'
          ? 'text-[var(--text-muted)]'
          : '';
    const TrendIcon = row.best === 'min' ? TrendingDown : TrendingUp;
    return (
      <div
        className={`relative flex w-full items-center ${tone} ${align === 'end' ? 'justify-end pl-6' : 'justify-center px-6'
          }`}
        title={best ? (row.best === 'min' ? 'Lowest of the compared projects' : 'Highest of the compared projects') : undefined}
      >
        {best && (
          <>
            <TrendIcon className="absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden="true" />
            <span className="sr-only">Best value, {row.best === 'min' ? 'lowest' : 'highest'}: </span>
          </>
        )}
        <div className={`min-w-0 max-w-full ${align === 'end' ? 'text-right' : 'text-center'}`}>
          {row.render(p)}
        </div>
      </div>
    );
  };

  const viewDetailsLink = (p: Project) => {
    if (isGuest) {
      return (
        <button
          type="button"
          onClick={() => toast('Sign up to view full project details', {
            action: { label: 'Get Started', onClick: () => router.push('/onboarding') }
          })}
          className="inline-block cursor-pointer text-xs font-semibold text-[var(--primary-strong)] underline underline-offset-4 hover:text-[var(--text-primary)]"
        >
          View details
        </button>
      );
    }
    return (
      <Link
        href={`/projects/${p.slug}`}
        className="inline-block text-xs font-semibold text-[var(--primary-strong)] underline underline-offset-4 hover:text-[var(--text-primary)]"
      >
        View details
      </Link>
    );
  };

  // 'center' = text button under the project name (kept, currently unused).
  // 'corner' = square icon pinned to the top-right of a mobile card.
  // 'icon'   = square icon over the desktop header image.
  const removeButton = (p: Project, variant: 'center' | 'corner' | 'icon' = 'center') => (
    <button
      type="button"
      onClick={() => removeProject(p.id)}
      aria-label={`Remove ${p.name} from comparison`}
      className={
        variant === 'icon'
          ? 'absolute right-3 top-3 z-10 flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] border border-white/20 bg-[#161513]/75 text-white transition-colors duration-150 hover:border-[var(--danger)] hover:bg-[var(--danger)]'
          : variant === 'corner'
            ? "relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-secondary)] transition-colors before:absolute before:-inset-2 before:content-[''] hover:border-[var(--danger)] hover:bg-[var(--danger-light)] hover:text-[var(--danger)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--danger)]"
            : 'mx-auto flex min-h-8 cursor-pointer items-center gap-1 rounded-[var(--radius-xs)] px-2.5 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-light)] hover:text-[var(--danger)]'
      }
      title={variant === 'center' ? undefined : 'Remove from comparison'}
    >
      <X className={variant === 'center' ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden="true" />
      {variant === 'center' && <>Remove</>}
    </button>
  );

  const renderMobileRowItem = (row: Row, p: Project) => (
    <li
      key={p.id}
      className={`-mx-2 grid grid-cols-[minmax(0,1fr)_minmax(0,55%)] items-center gap-3 rounded-[var(--radius-xs)] px-2 py-2.5 ${isBest(row, p) ? 'bg-[var(--success-light)]' : ''
        }`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <ProjectAvatar project={p} size={28} />
        <span className="line-clamp-2 break-words text-sm font-semibold leading-snug text-[var(--text-primary)]">{p.name}</span>
      </span>
      <div className="min-w-0 break-words text-sm">{renderCell(row, p, 'end')}</div>
    </li>
  );

  const rowHeading = (row: Row, isDifferent: boolean) => (
    <span className="flex w-full items-center justify-between gap-2">
      <span className="min-w-0 break-words">{row.label}</span>
      {isDifferent && (
        <span className="ml-auto shrink-0 rounded-[var(--radius-xs)] border border-[var(--primary-strong)]/25 bg-[var(--surface)] px-2 py-0.5 text-xs font-semibold text-[var(--primary-strong)]">
          Differs
        </span>
      )}
    </span>
  );

  return (
    <div className="min-h-screen bg-[var(--background)] pb-40">
      {pageHero}
      {/* Header */}
      <div className="sticky top-16 z-30 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:gap-4 sm:px-6">
          <Link
            href="/explore"
            aria-label="Back to Explore"
            className="rounded-[var(--radius-xs)] p-2 transition-colors hover:bg-[var(--surface-raised)]"
          >
            <ArrowLeft className="h-5 w-5 text-[var(--text-secondary)]" aria-hidden="true" />
          </Link>
          <h2
            className="flex-1 text-base font-bold text-[var(--text-primary)] sm:text-lg"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Comparing {projects.length} Project{projects.length !== 1 ? 's' : ''}
          </h2>
          <ShareComparisonButton projects={projects.map((p) => ({ id: p.id, name: p.name }))} />
          {projects.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                if (isGuest) {
                  const next = encodeURIComponent(safeInternalPath(window.location.pathname + window.location.search));
                  router.push(`/auth/signin?next=${next}`);
                  return;
                }
                setAiOpen(true);
              }}
              className="min-h-9 cursor-pointer rounded-[var(--radius-xs)] bg-[var(--surface-dark)] px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[var(--primary-strong)] sm:text-sm"
            >
              Ask AI which fits me
            </button>
          )}
          <Link
            href="/explore"
            className="flex items-center gap-1 text-xs font-semibold text-[var(--primary-strong)] hover:underline"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add More
          </Link>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold text-[var(--text-muted)]" role="status" aria-live="polite">
            {visibleRows.length} row{visibleRows.length !== 1 ? 's' : ''}{diffOnly ? ' that differ' : ''}
          </p>
          <div className="flex items-center gap-4">
            {financeReady && !isGuest && (
              <button
                type="button"
                onClick={() => setFinanceFormOpen((prev) => !prev)}
                aria-expanded={financeFormOpen}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--primary-strong)] hover:underline"
              >
                {financeFormOpen ? 'Hide finance inputs' : 'Edit your finances'}
                {financeFormOpen ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>
            )}
            <label className="flex cursor-pointer select-none items-center gap-2 text-xs font-bold text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={diffOnly}
                onChange={e => setDiffOnly(e.target.checked)}
                className="h-4 w-4"
              />
              Differences only
            </label>
          </div>
        </div>

        {financeReady && !isGuest && financeFormOpen && (
          <div className="mb-4 rounded-[var(--radius)] border border-[var(--border)] bg-white p-4">
            <FinanceProfileForm finance={finance} onChange={updateFinance} />
          </div>
        )}

        {diffOnly && visibleRows.length === 0 && (
          <p className="mb-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 text-sm text-[var(--text-secondary)]">
            These projects match on every compared row. Turn off &quot;Differences only&quot; to see all rows.
          </p>
        )}

        {/* ── Mobile: row-first stacked sections (no horizontal scroll) ── */}
        <div className="md:hidden space-y-3">
          <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--text-secondary)]">Projects</h3>
              <span className="text-xs font-bold text-[var(--text-muted)]">{projects.length} selected</span>
            </div>
            <ul className="mt-3 space-y-2.5">
              {projects.map(p => {
                const price = priceFrom(p);
                const reraLabel =
                  p.reraStatus === 'registered'
                    ? 'RERA registered'
                    : p.reraStatus === 'expired'
                      ? 'RERA expired'
                      : p.reraStatus === 'not_registered'
                        ? 'RERA not registered'
                        : null;
                return (
                  <li
                    key={p.id}
                    className="grid grid-cols-[56px_minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3"
                  >
                    {/* thumbnail spans all three rows */}
                    <div className="row-span-3 flex items-center self-center">
                      <ProjectAvatar project={p} size={56} />
                    </div>

                    {/* row 1: name (left) + Remove (top-right corner) */}
                    <p
                      className="col-start-2 row-start-1 line-clamp-2 min-w-0 pr-1 text-sm font-bold leading-snug text-[var(--text-primary)]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {p.name}
                    </p>
                    <div className="col-start-3 row-start-1 self-start justify-self-end">
                      {removeButton(p, 'corner')}
                    </div>

                    {/* row 2: location */}
                    <p className="col-span-2 col-start-2 row-start-2 flex min-w-0 items-center gap-1 text-xs text-[var(--text-muted)]">
                      <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{p.location}</span>
                    </p>

                    {/* row 3: price (bottom-left) + RERA status (bottom-right) */}
                    <div className="col-span-2 col-start-2 row-start-3 flex items-center justify-between gap-2">
                      {price !== null ? (
                        <span className="whitespace-nowrap rounded-full bg-[var(--primary-light)] px-2 py-0.5 text-[11px] font-bold text-[var(--primary-strong)]">
                          From {formatINR(price)}
                        </span>
                      ) : <span />}
                      {reraLabel && (
                        <span
                          className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            p.reraStatus === 'registered'
                              ? 'bg-[var(--success-light)] text-[var(--success)]'
                              : 'bg-[var(--danger-light)] text-[var(--danger)]'
                          }`}
                        >
                          {reraLabel}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {freeRows.map((row, i) => {
            const isDifferent = differs(row);
            return (
              <Fragment key={`${row.label}-${i}`}>
                {showSection(freeRows, i) && (
                  <h2 className="px-1 pt-3 text-xs font-bold text-[var(--text-primary)]">
                    {row.section}
                  </h2>
                )}
                <section
                  aria-labelledby={`compare-row-${i}`}
                  className={`rounded-[var(--radius)] border border-[var(--border)] p-4 ${isDifferent ? 'bg-[var(--primary-glow)]' : 'bg-[var(--surface)]'
                    }`}
                >
                  <h3 id={`compare-row-${i}`} className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                    {rowHeading(row, isDifferent)}
                  </h3>
                  {row.fullRow ? (
                    <div className="mt-3">{row.fullRow}</div>
                  ) : (
                    <ul className="mt-3 divide-y divide-[var(--border)]">
                      {projects.map(p => renderMobileRowItem(row, p))}
                    </ul>
                  )}
                </section>
              </Fragment>
            );
          })}

          {lockedRows.length > 0 && (
            <GuestGate
              isGuest={true}
              label={`${lockedRows.length} more comparison rows, sign up to unlock`}
              blur={true}
            >
              <div className="space-y-3">
                {lockedRows.map((row, i) => {
                  const isDifferent = differs(row);
                  return (
                    <Fragment key={`${row.label}-${i}`}>
                      {showSection(lockedRows, i, freeRows[freeRows.length - 1]) && (
                        <h2 className="px-1 pt-3 text-xs font-bold text-[var(--text-primary)]">
                          {row.section}
                        </h2>
                      )}
                      <section
                        aria-labelledby={`compare-locked-row-${i}`}
                        className={`rounded-[var(--radius)] border border-[var(--border)] p-4 ${isDifferent ? 'bg-[var(--primary-glow)]' : 'bg-[var(--surface)]'
                          }`}
                      >
                        <h3 id={`compare-locked-row-${i}`} className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                          {rowHeading(row, isDifferent)}
                        </h3>
                        {row.fullRow ? (
                          <div className="mt-3">{row.fullRow}</div>
                        ) : (
                          <ul className="mt-3 divide-y divide-[var(--border)]">
                            {projects.map(p => renderMobileRowItem(row, p))}
                          </ul>
                        )}
                      </section>
                    </Fragment>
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
                style={{ minWidth: `${projects.length * 240 + 192}px` }}
              >
                <thead>
                  <tr>
                    <th className="sticky left-0 z-10 w-36 min-w-[144px] max-w-[144px] border border-[var(--border)] bg-[var(--surface-raised)] p-2.5 text-left text-xs font-semibold text-[var(--text-primary)] sm:w-48 sm:min-w-[192px] sm:max-w-[192px] sm:p-3">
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
                          {removeButton(p, 'icon')}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {freeRows.map((row, i) => {
                    const isDifferent = differs(row);
                    const rowBg = isDifferent ? 'bg-[var(--primary-glow)]' : i % 2 === 0 ? 'bg-[var(--surface)]' : 'bg-[var(--background)]';
                    return (
                      <Fragment key={`${row.label}-${i}`}>
                        {showSection(freeRows, i) && (
                          <tr className="bg-[var(--surface-raised)]">
                            <td className="sticky left-0 z-10 border border-[var(--border)] bg-[var(--surface-raised)] p-2.5 text-xs font-bold text-[var(--text-primary)] sm:p-3">
                              {row.section}
                            </td>
                            {projects.map(p => (
                              <td key={p.id} className="truncate border border-[var(--border)] p-2 text-center text-xs font-medium text-[var(--text-muted)]">
                                {p.name}
                              </td>
                            ))}
                          </tr>
                        )}
                        <tr className={rowBg}>
                          <td className={`sticky left-0 z-10 border border-[var(--border)] p-2.5 text-xs font-semibold text-[var(--text-secondary)] sm:p-3 ${rowBg}`}>
                            <span className="flex items-center gap-1.5">
                              {rowHeading(row, isDifferent)}
                            </span>
                          </td>
                          {row.fullRow ? (
                            <td colSpan={projects.length} className="p-3 sm:p-4 border border-[var(--border)] align-middle">
                              {row.fullRow}
                            </td>
                          ) : (
                            projects.map(p => (
                              <td
                                key={p.id}
                                className={`w-[200px] sm:w-[240px] min-w-[200px] sm:min-w-[240px] max-w-[200px] sm:max-w-[240px] p-2 sm:p-3 text-center border border-[var(--border)] align-middle ${isBest(row, p) ? 'bg-[var(--success-light)]' : ''
                                  }`}
                              >
                                {renderCell(row, p)}
                              </td>
                            ))
                          )}
                        </tr>
                      </Fragment>
                    );
                  })}
                  {lockedRows.length > 0 && (
                    <tr>
                      <td colSpan={projects.length + 1} className="p-0">
                        <GuestGate
                          isGuest={true}
                          label={`${lockedRows.length} more comparison rows, sign up to unlock`}
                          blur={true}
                        >
                          <table className="w-full border-collapse table-fixed pointer-events-none">
                            <tbody>
                              {lockedRows.map((row, i) => {
                                const isDifferent = differs(row);
                                const rowBg = isDifferent ? 'bg-[var(--primary-glow)]' : i % 2 === 0 ? 'bg-[var(--surface)]' : 'bg-[var(--background)]';
                                return (
                                  <Fragment key={`${row.label}-${i}`}>
                                    {showSection(lockedRows, i, freeRows[freeRows.length - 1]) && (
                                      <tr className="bg-[var(--surface-raised)]">
                                        <td className="border border-[var(--border)] bg-[var(--surface-raised)] p-2.5 text-xs font-bold text-[var(--text-primary)] sm:p-3">
                                          {row.section}
                                        </td>
                                        {projects.map(p => (
                                          <td key={p.id} className="truncate border border-[var(--border)] p-2 text-center text-xs font-medium text-[var(--text-muted)]">
                                            {p.name}
                                          </td>
                                        ))}
                                      </tr>
                                    )}
                                    <tr className={rowBg}>
                                      <td className={`w-36 min-w-[144px] max-w-[144px] border border-[var(--border)] p-2.5 text-xs font-semibold text-[var(--text-secondary)] sm:w-48 sm:min-w-[192px] sm:max-w-[192px] sm:p-3 ${rowBg}`}>
                                        <span className="flex items-center gap-1.5">
                                          {rowHeading(row, isDifferent)}
                                        </span>
                                      </td>
                                      {row.fullRow ? (
                                        <td colSpan={projects.length} className="p-3 sm:p-4 border border-[var(--border)] align-middle">
                                          {row.fullRow}
                                        </td>
                                      ) : (
                                        projects.map(p => (
                                          <td
                                            key={p.id}
                                            className={`w-[200px] sm:w-[240px] min-w-[200px] sm:min-w-[240px] max-w-[200px] sm:max-w-[240px] p-2 sm:p-3 text-center border border-[var(--border)] align-middle ${isBest(row, p) ? 'bg-[var(--success-light)]' : ''
                                              }`}
                                          >
                                            {renderCell(row, p)}
                                          </td>
                                        ))
                                      )}
                                    </tr>
                                  </Fragment>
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

      {aiOpen && projects.length >= 2 && (
        <AskAIModal
          isOpen={aiOpen}
          onClose={() => setAiOpen(false)}
          project={projects[0]}
          compareProjects={projects.slice(1, 4)}
          initialQuestion={`Compare ${projects.map((p) => p.name).join(', ')}. Which fits my budget, location and timeline best, and what are the trade-offs?`}
        />
      )}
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
