'use client';

import { Project, UnitConfig } from "@/types/project";
import type { UserIntent } from "@/types/user";
import type { StoredFinance } from "@/lib/finance-profile";
import PropertyFitBadge from "./PropertyFitBadge";
import ProjectImage from "./ProjectImage";
import { formatINR } from "@/lib/finance-calculations";
import { MapPin, ShieldAlert, ShieldCheck, Bookmark, Building2, TriangleAlert, Info } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { addToCompare } from "@/lib/utils";
import { storage, STORAGE_KEYS } from "@/lib/storage";
import { toast } from "sonner";
import { useGuestMode } from "@/hooks/useGuestMode";
import { useRouter } from "next/navigation";
import { AUTH_SIGNUP_HREF } from "@/lib/auth-links";
import { MAX_COMPARE_PROJECTS } from "@/lib/guest-config";

import { formatPossession } from "@/lib/match-score";

interface ProjectCardProps {
  project: Project;
  matchedUnit?: UnitConfig;
  index?: number;
  hideRiskBadge?: boolean;
  hideCuratedButton?: boolean;
  priority?: boolean;
  userIntent?: UserIntent | null;
  finance?: StoredFinance | null;
  isComparing?: boolean;
  onCompare?: () => void;
}

function ConfigTooltip() {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();

  return (
    <div className="relative inline-flex justify-end">
      <button
        type="button"
        aria-label="What does configuration mean?"
        aria-expanded={open}
        aria-controls={tooltipId}
        className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-xs)] py-0.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/30"
        onClick={(e) => { e.stopPropagation(); setOpen(v => !v); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
      >
        <span>Configurations</span>
        <Info className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
      </button>
      {open && (
        <div
          id={tooltipId}
          role="tooltip"
          className="absolute right-0 top-6 z-20 w-52 rounded-[var(--radius-sm)] bg-[var(--surface-dark)] px-3 py-2 text-left text-xs leading-relaxed text-[var(--text-inverse)] shadow-[var(--shadow-lg)]"
        >
          Unit layouts offered in this project, each with distinct carpet areas and pricing.
        </div>
      )}
    </div>
  );
}

export default function ProjectCard({
  project, hideRiskBadge = false, hideCuratedButton, priority = false, userIntent, finance, isComparing: isComparingProp, onCompare
}: ProjectCardProps) {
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
    return match ? match[1].replace(/\s+/, ' ') : type.split(' ')[0];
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
      : `${bhkValues[0]}-${bhkValues[bhkValues.length - 1]} BHK`
    : unitTypes.length
      ? unitTypes.slice(0, 2).map(shortLabel).join(', ')
      : null;

  const areas = project.unitConfigs
    .map(unit => unit.area)
    .filter((area): area is number => typeof area === 'number' && area > 0);
  const areaLabel = areas.length
    ? Math.min(...areas) === Math.max(...areas)
      ? `${Math.min(...areas).toLocaleString('en-IN')} sq ft`
      : `${Math.min(...areas).toLocaleString('en-IN')}-${Math.max(...areas).toLocaleString('en-IN')} sq ft`
    : null;

  const possessionFact =
    project.possessionDate && !Number.isNaN(new Date(project.possessionDate).getTime())
      ? `Possession ${formatPossession(project)}`
      : null;

  // Deduplicate BHK from the structured fact strip since Configurations displays BHK chips above.
  const facts = [possessionFact, areaLabel].filter((fact): fact is string => Boolean(fact));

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
      const saved = storage.get<string[]>(STORAGE_KEYS.SAVED_IDS, []);
      setIsCurated(curated.includes(project.id) || saved.includes(project.id));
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
    if (!exists && current.length >= MAX_COMPARE_PROJECTS) {
      toast.error(`You can compare up to ${MAX_COMPARE_PROJECTS} projects`);
      return;
    }
    addToCompare(project);
  };

  const toggleCurated = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.blur();
    const curated = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []);
    const saved = storage.get<string[]>(STORAGE_KEYS.SAVED_IDS, []);
    const exists = curated.includes(project.id) || saved.includes(project.id);
    const updated = exists
      ? curated.filter((id: string) => id !== project.id)
      : [...curated, project.id];
    storage.set(STORAGE_KEYS.CURATED_IDS, updated);
    if (exists && saved.includes(project.id)) {
      storage.set(STORAGE_KEYS.SAVED_IDS, saved.filter((id: string) => id !== project.id));
    }
    setIsCurated(!exists);
    window.dispatchEvent(new Event('curatedUpdated'));
    if (!exists && isGuest) {
      toast(`Saved ${project.name} to your local shortlist`, {
        action: { label: 'Sign up to sync', onClick: () => router.push(AUTH_SIGNUP_HREF) }
      });
    } else if (exists) {
      toast(`Removed ${project.name} from shortlist`, {
        action: {
          label: 'Undo',
          onClick: () => {
            const cur = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []);
            if (!cur.includes(project.id)) {
              storage.set(STORAGE_KEYS.CURATED_IDS, [...cur, project.id]);
              setIsCurated(true);
              window.dispatchEvent(new Event('curatedUpdated'));
            }
          }
        }
      });
    }
  };

  return (
    <article
      className="group relative flex flex-col overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)] card-hover"
    >
      {/* Unified Shortlist toggle (works locally for guests + synced for members) */}
      {!hideCuratedButton && (
        <button
          type="button"
          aria-label={isCurated ? `Remove ${project.name} from shortlist` : `Save ${project.name} to shortlist`}
          aria-pressed={isCurated}
          onClick={toggleCurated}
          title={isCurated ? 'Remove from shortlist' : 'Save to shortlist'}
          className={`absolute right-3 top-3 z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] border transition-colors duration-150 ${
            isCurated
              ? 'border-[var(--primary-strong)] bg-[var(--primary-strong)] text-white'
              : 'border-white/20 bg-[#161513]/75 text-white [@media(hover:hover)]:hover:bg-[var(--primary-strong)]'
          }`}
        >
          <Bookmark className={`h-4 w-4 ${isCurated ? 'fill-current' : ''}`} aria-hidden="true" />
        </button>
      )}

      {/* Photo header */}
      <Link href={`/projects/${project.slug}`} className="block">
        <div className="relative h-48 overflow-hidden bg-[var(--surface-raised)]">
          <div className="relative h-48 w-full">
            <ProjectImage
              src={project.images?.[0] ?? ''}
              alt={project.name}
              priority={priority}
              sizes="(max-width: 768px) 100vw, 400px"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[#161513]/80 via-[#161513]/20 to-transparent" />

          {/* RERA + Litigation status labels — top-left overlay */}
          <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-1.5 pr-14">
            {project.reraStatus === 'registered' && (
              <div className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[#161513]/85 px-2.5 py-1 text-xs font-semibold text-white">
                <ShieldCheck className="h-3.5 w-3.5 text-[#4ADE80]" aria-hidden="true" />
                <span>RERA registered</span>
              </div>
            )}
            {(project.reraStatus === 'expired' || project.reraStatus === 'not_registered') && (
              <div className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--danger)] px-2.5 py-1 text-xs font-semibold text-white">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{project.reraStatus === 'expired' ? 'RERA expired' : 'RERA not registered'}</span>
              </div>
            )}
            {!hideRiskBadge && project.litigation && (
              <div className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--warning)] px-2 py-1 text-xs font-semibold text-white">
                <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Litigation noted</span>
              </div>
            )}
          </div>

          {/* Project name + location at bottom */}
          <div className="absolute bottom-3 left-4 right-4">
            <h3
              className="text-lg font-bold leading-snug text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {project.name}
            </h3>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-white/85">
              <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{project.location}, {project.city}</span>
            </p>
          </div>
        </div>
      </Link>

      {/* Builder row */}
      {project.builderName && (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--background)]/60 px-4 py-2">
          <div className="flex min-w-0 items-center gap-1.5 text-[var(--text-secondary)]">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <span className="truncate text-xs font-medium">
              {project.builderName}
            </span>
          </div>
        </div>
      )}

      {/* Brief fit checks (up to 4 plain facts, or "Set your brief to check fit") */}
      <div className="border-b border-[var(--border)] px-4 py-2.5">
        <PropertyFitBadge project={project} intent={userIntent} finance={finance} />
      </div>

      {/* Spec Body */}
      <div className="flex flex-1 flex-col space-y-3.5 px-4 pb-4 pt-3.5">
        {/* Price + Config row */}
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="mb-1 text-xs font-medium text-[var(--text-muted)]">
              Starting price
            </p>
            <p
              className="whitespace-nowrap text-[24px] font-bold leading-none tracking-tight text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {minPrice !== null ? formatINR(minPrice) : (
                <span className="text-base font-semibold text-[var(--text-secondary)]">Price on request</span>
              )}
            </p>
          </div>

          <div className="shrink-0 text-right">
            <div className="mb-1 flex items-center justify-end">
              <ConfigTooltip />
            </div>
            <div className="flex flex-wrap items-center justify-end gap-1">
              {visibleTypes.map(type => (
                <span
                  key={type}
                  className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2 py-0.5 font-mono text-xs font-medium text-[var(--text-primary)]"
                >
                  {shortLabel(type)}
                </span>
              ))}
              {hiddenCount > 0 && (
                <Link
                  href={`/projects/${project.slug}`}
                  onClick={e => e.stopPropagation()}
                  className="rounded-[var(--radius-xs)] border border-[var(--primary-strong)]/30 bg-[var(--primary-light)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--primary-strong)] transition-colors hover:bg-[var(--primary-strong)] hover:text-white"
                >
                  +{hiddenCount}
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Structured fact strip */}
        {facts.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-y border-[var(--border)] py-2 text-xs text-[var(--text-secondary)]">
            {facts.map((fact, idx) => (
              <span key={fact} className="inline-flex items-center gap-2.5">
                {idx > 0 && <span aria-hidden="true" className="h-3 w-px bg-[var(--border-strong)]" />}
                <span>{fact}</span>
              </span>
            ))}
          </div>
        )}

        {/* Action footer */}
        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleCompare}
            aria-pressed={isComparing}
            className={`inline-flex min-h-10 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] border px-3.5 text-xs font-semibold transition-colors duration-150 ${
              isComparing
                ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--text-primary)]'
            }`}
          >
            {isComparing ? 'In comparison' : 'Compare'}
          </button>

          <Link
            href={`/projects/${project.slug}`}
            className="inline-flex min-h-10 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--surface-dark)] px-4 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[var(--primary-strong)]"
          >
            View details
          </Link>
        </div>
      </div>
    </article>
  );
}
