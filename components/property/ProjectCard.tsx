'use client';

import { Project, UnitConfig } from "@/types/project";
import PropertyFitBadge from "./PropertyFitBadge";
import InsightsPanel from "./InsightsPanel";
import WhyThisFitsYou from "./WhyThisFitsYou";
import ProjectImage from "./ProjectImage";
import { formatINR } from "@/lib/finance-calculations";
import { MapPin, ChevronRight, ShieldCheck, Plus, Check, Building2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { addToCompare } from "@/lib/utils";
import { storage, STORAGE_KEYS } from "@/lib/storage";
import { toast } from "sonner";
import { useGuestMode } from "@/hooks/useGuestMode";
import { useRouter } from "next/navigation";

import { formatPossession, getTopMismatch, type WeightedMatchBreakdown } from "@/lib/match-score";

interface ProjectCardProps {
  project: Project;
  matchedUnit?: UnitConfig;
  index?: number;
  hideRiskBadge?: boolean;
  hideCuratedButton?: boolean;
  priority?: boolean;
  matchScore?: number;
  matchBreakdown?: WeightedMatchBreakdown | null;
  isComparing?: boolean;
  onCompare?: () => void;
}

function ConfigTooltip() {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="What does configuration mean?"
        aria-expanded={open}
        aria-controls={tooltipId}
        className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--surface-raised)] text-xs font-bold text-[var(--text-muted)] transition-colors hover:bg-[var(--primary-light)] hover:text-[var(--primary)]"
        onClick={(e) => { e.stopPropagation(); setOpen(v => !v); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
      >
        ?
      </button>
      {open && (
        <div
          id={tooltipId}
          role="tooltip"
          className="absolute right-0 top-7 z-50 w-48 rounded-xl bg-[var(--text-primary)] px-3 py-2 text-xs leading-relaxed text-[var(--background)] shadow-lg"
        >
          Unit types available in this project — each with different sizes and price ranges.
          <div className="absolute -top-1 right-2 h-2 w-2 rotate-45 rounded-[1px] bg-[var(--text-primary)]" />
        </div>
      )}
    </div>
  );
}

export default function ProjectCard({
  project, matchedUnit, hideCuratedButton, priority = false, matchScore, matchBreakdown, isComparing: isComparingProp, onCompare
}: ProjectCardProps) {
  const displayUnit = matchedUnit || project.unitConfigs[0];
  const prices = project.unitConfigs.map(u => u.price).filter((n): n is number => typeof n === 'number' && n > 0);
  const minPrice = prices.length ? Math.min(...prices) : null;

  const { isGuest: isGuestRaw, isChecking } = useGuestMode();
  const isGuest = !isChecking && isGuestRaw;
  const router = useRouter();

  const [isComparing, setIsComparing] = useState(isComparingProp ?? false);
  const [isCurated, setIsCurated] = useState(false);

  const unitTypes = Array.from(new Set(project.unitConfigs.map(u => u.type || 'Unit')));

  const shortLabel = (type: string) => {
    const match = type.match(/(\d+(?:\.\d+)?\s*BHK)/i);
    return match ? match[1].replace(/\s+/, '') : type.split(' ')[0];
  };

  const bhkValues = Array.from(new Set(
    project.unitConfigs
      .map(unit => (unit.type || '').match(/(\d+(?:\.\d+)?)\s*BHK/i)?.[1])
      .filter((value): value is string => Boolean(value))
      .map(Number)
  )).sort((a, b) => a - b);
  const bhkLabel = bhkValues.length
    ? bhkValues.length === 1
      ? `${bhkValues[0]} BHK`
      : `${bhkValues[0]}–${bhkValues[bhkValues.length - 1]} BHK`
    : unitTypes.length
      ? unitTypes.slice(0, 2).map(shortLabel).join(' · ')
      : null;

  const areas = project.unitConfigs
    .map(unit => unit.area)
    .filter((area): area is number => typeof area === 'number' && area > 0);
  const areaLabel = areas.length
    ? Math.min(...areas) === Math.max(...areas)
      ? `${Math.min(...areas).toLocaleString('en-IN')} sq ft`
      : `${Math.min(...areas).toLocaleString('en-IN')}–${Math.max(...areas).toLocaleString('en-IN')} sq ft`
    : null;

  const possessionFact =
    project.possessionDate && !Number.isNaN(new Date(project.possessionDate).getTime())
      ? `Possession ${formatPossession(project)}`
      : null;

  const facts = [possessionFact, bhkLabel, areaLabel].filter((fact): fact is string => Boolean(fact));
  const topMismatch = getTopMismatch(matchBreakdown);

  const MAX_VISIBLE_CONFIGS = 2;
  const visibleTypes = unitTypes.slice(0, MAX_VISIBLE_CONFIGS);
  const hiddenCount = unitTypes.length - MAX_VISIBLE_CONFIGS;

  useEffect(() => {
    const checkCompare = () => {
      const current = storage.get<any[]>(STORAGE_KEYS.COMPARE_ITEMS, []);
      setIsComparing(!!current.find(p => p.id === project.id));
    };
    const checkCurated = () => {
      const curated = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []);
      setIsCurated(curated.includes(project.id));
    };
    checkCompare();
    checkCurated();
    window.addEventListener('compareUpdated', checkCompare);
    window.addEventListener('curatedUpdated', checkCurated);
    return () => {
      window.removeEventListener('compareUpdated', checkCompare);
      window.removeEventListener('curatedUpdated', checkCurated);
    };
  }, [project.id]);

  const handleCompare = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (onCompare) {
      onCompare();
      return;
    }
    const current = storage.get<any[]>(STORAGE_KEYS.COMPARE_ITEMS, []);
    const exists = current.find(p => p.id === project.id);
    if (!exists && current.length >= 5) {
      toast.error("You can compare maximum 5 projects");
      return;
    }
    addToCompare(project);
  };

  const toggleCurated = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const curated = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []);
    const exists = curated.includes(project.id);
    const updated = exists
      ? curated.filter((id: string) => id !== project.id)
      : [...curated, project.id];
    storage.set(STORAGE_KEYS.CURATED_IDS, updated);
    setIsCurated(!exists);
    window.dispatchEvent(new Event('curatedUpdated'));
  };

  return (
    <div
      className="group bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius)] shadow-[var(--shadow-sm)] card-hover overflow-hidden flex flex-col relative"
      style={{ minHeight: '360px' }}
    >
      {/* Dashboard + / ✓ button */}
      {!hideCuratedButton && (
        <button
          type="button"
          aria-label={isCurated ? `Remove ${project.name} from dashboard` : `Add ${project.name} to dashboard`}
          aria-pressed={isCurated}
          onClick={e => {
            if (isGuest) {
              toast('Sign up to save projects to your Dashboard', {
                action: { label: 'Get Started — Free', onClick: () => router.push('/onboarding') }
              });
              return;
            }
            toggleCurated(e);
          }}
          title={isCurated ? 'Remove from Dashboard' : 'Add to Dashboard'}
          className={`absolute right-3 top-3 z-30 flex h-9 w-9 items-center justify-center rounded-full
            shadow-sm transition-all duration-150 hover:scale-110 ${isCurated
              ? 'bg-[var(--primary)] text-white'
              : 'bg-black/40 text-white hover:bg-[var(--primary)]'
            }`}
        >
          {isCurated
            ? <Check className="h-4 w-4" aria-hidden="true" />
            : <Plus className="h-4 w-4" aria-hidden="true" />
          }
        </button>
      )}

      {/* Image section */}
      <Link href={`/projects/${project.slug}`} className="block">
        <div className="relative h-48 overflow-hidden bg-[var(--surface-raised)]">
          <div className="relative w-full h-48 group-hover:scale-105 transition-transform duration-300">
            <ProjectImage
              src={project.images?.[0] ?? ''}
              alt={project.name}
              priority={priority}
              sizes="(max-width: 768px) 100vw, 400px"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />

          {/* RERA registered badge — top-left overlay */}
          {project.reraStatus === 'registered' && (
            <div
              className="group/rera absolute left-2.5 top-2.5 z-10 rounded-full focus-visible:ring-2 focus-visible:ring-white/80"
              tabIndex={0}
              role="img"
              aria-label="RERA registered"
            >
              <div
                className="flex h-6 w-6 cursor-default items-center justify-center rounded-full"
                style={{ background: 'rgba(22,163,74,0.45)', border: '1px solid rgba(22,163,74,0.55)' }}
              >
                <ShieldCheck className="h-3.5 w-3.5 text-green-300" aria-hidden="true" />
              </div>
              {/* Tooltip */}
              <div className="pointer-events-none absolute left-0 top-8 z-50 whitespace-nowrap rounded-lg bg-[var(--text-primary)] px-2 py-1 text-xs font-bold text-[var(--background)] opacity-0 shadow-lg transition-opacity duration-150 group-hover/rera:opacity-100 group-focus-visible/rera:opacity-100">
                RERA registered
                <div className="absolute -top-1 left-2 h-2 w-2 rotate-45 rounded-[1px] bg-[var(--text-primary)]" />
              </div>
            </div>
          )}

          {/* Project name + location at bottom */}
          <div className="absolute bottom-3 left-4 right-4">
            <h3 className="text-lg font-bold text-white leading-tight"
              style={{ fontFamily: 'var(--font-display)' }}>{project.name}</h3>
            <div className="flex items-center gap-1 text-white/80 text-xs mt-0.5">
              <MapPin className="w-3 h-3" />
              <span>{project.location}, {project.city}</span>
            </div>
          </div>
        </div>
      </Link>

      {/* Match + Builder row */}
      {typeof matchScore === 'number' && matchScore >= 0 && (
        <div className="flex items-center justify-between px-4 pt-3">
          <PropertyFitBadge score={matchScore} breakdown={matchBreakdown} />
          {project.builderName && (
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-4 rounded-full bg-[var(--surface-raised)] border border-[var(--border)] flex items-center justify-center shrink-0">
                <Building2 className="w-2.5 h-2.5 text-[var(--text-muted)]" />
              </div>
              <span className="max-w-[110px] truncate text-xs font-medium text-[var(--text-muted)]">
                {project.builderName}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Body */}
      <div className="px-4 pb-4 pt-3 flex flex-col flex-1 space-y-3">
        {/* Price + Config row */}
        <div className="flex items-end justify-between gap-2">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-widest text-[var(--text-muted)]">
              Starting from
            </p>
            <p className="text-[26px] font-black text-[var(--text-primary)] tracking-tight leading-none whitespace-nowrap" style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.03em' }}>
              {minPrice !== null ? formatINR(minPrice) : <span className="text-base font-semibold text-[var(--text-secondary)]">Price on request</span>}
            </p>
          </div>

          <div className="text-right shrink-0">
            <div className="flex items-center gap-1 justify-end mb-0.5">
              <span className="text-xs font-bold uppercase tracking-widest text-[var(--text-muted)]">
                Configurations
              </span>
              <ConfigTooltip />
            </div>
            <div className="flex items-center gap-1 justify-end flex-wrap">
              {visibleTypes.map(type => (
                <span
                  key={type}
                  className="rounded-md border border-[var(--border)] bg-transparent px-2 py-0.5 text-xs font-bold tracking-wide text-[var(--text-secondary)]"
                >
                  {shortLabel(type)}
                </span>
              ))}
              {hiddenCount > 0 && (
                <Link
                  href={`/projects/${project.slug}`}
                  onClick={e => e.stopPropagation()}
                  className="rounded-md border border-[var(--primary)]/30 px-2 py-0.5 text-xs font-bold text-[var(--primary)] transition-colors hover:bg-[var(--primary-light)]"
                >
                  +{hiddenCount}
                </Link>
              )}
            </div>
          </div>
        </div>

        {facts.length > 0 && (
          <p className="text-xs text-[var(--text-secondary)]">{facts.join(' · ')}</p>
        )}

        {/* Divider */}
        <div className="h-px bg-[var(--border)]" />

        {/* Why this fits */}
        <WhyThisFitsYou project={project} matchedUnit={displayUnit} variant="card" mismatch={topMismatch} />

        {/* Pros + cons */}
        <InsightsPanel pros={project.pros} cons={project.cons} variant="card" />

        {/* Footer */}
        <div className="flex items-center justify-between pt-1 gap-2">
          <button
            type="button"
            onClick={handleCompare}
            aria-pressed={isComparing}
            className={`flex min-h-8 cursor-pointer items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold transition-all duration-150
              ${isComparing
                ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                : 'border-[var(--primary)] bg-transparent text-[var(--primary)] hover:bg-[var(--primary-light)]'
              }`}
          >
            {isComparing ? 'Comparing' : 'Compare'}
          </button>

          <Link
            href={`/projects/${project.slug}`}
            className="flex min-h-8 items-center gap-1 rounded-full border border-[var(--primary)] bg-[var(--primary)] px-3 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90"
          >
            View details
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
