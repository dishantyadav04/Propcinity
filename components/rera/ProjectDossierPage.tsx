"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  MapPin,
  QrCode,
  RefreshCw,
  Search,
  Share2,
  Users,
} from "lucide-react";
import type { ProjectDossier } from "@/lib/rera/types";
import { SAMPLE_PROJECT_OPTIONS } from "@/lib/rera/sample-project-list";
import {
  computePossessionDelta,
  formatDate,
  formatNumber,
  formatRelativeSync,
} from "@/lib/rera/format";
import { parseMahaReraNumber } from "@/lib/rera/rera-id";
import { isSnapshotFresh } from "@/lib/rera/snapshot-freshness";
import {
  getPortalLookupCache,
  putPortalLookupCache,
  type PortalLookupPayload,
} from "@/lib/rera/portal-lookup-cache";
import {
  DisclosureTabs,
  type DisclosureTabId,
} from "@/components/rera/DisclosureTabs";

interface ProjectDossierPageProps {
  initialProject: ProjectDossier;
  initialTab?: DisclosureTabId;
}

export function ProjectDossierPage({ initialProject, initialTab }: ProjectDossierPageProps) {
  const router = useRouter();
  const [project, setProject] = useState<ProjectDossier>(initialProject);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  // Subscribe state
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  const [subError, setSubError] = useState<string | null>(null);

  // Live MahaRERA search bar: any RERA number typed/pasted resolves in one step.
  const [searchQuery, setSearchQuery] = useState(initialProject.reraId);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchMode, setSearchMode] = useState<"lookup" | "refresh" | "auto" | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchMatches, setSearchMatches] = useState<
    Array<{ reraId: string; name: string; promoter: string; district: string }>
  >([]);
  const [lookupNotice, setLookupNotice] = useState<string | null>(null);
  const lookupSeqRef = useRef(0);
  const lookupAbortRef = useRef<AbortController | null>(null);
  const lastAutoLookupRef = useRef(initialProject.reraId.toUpperCase());
  const autoRefreshedRef = useRef<string | null>(null);

  // Support ?tab= deep links from the Propcinity Chrome extension summarized dossier
  // (resolved on the server and passed in as initialTab). Scroll the dossier into view.
  useEffect(() => {
    if (!initialTab) return;
    const timer = window.setTimeout(() => {
      document.getElementById("section-disclosures")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [initialTab]);

  useEffect(() => {
    return () => {
      lookupAbortRef.current?.abort();
    };
  }, []);

  async function runLookup(
    rawQuery: string,
    options: { refresh?: boolean; auto?: boolean } = {}
  ) {
    const q = rawQuery.trim();
    if (q.length < 3) {
      setSearchError("Enter at least 3 characters (RERA ID or project name).");
      return;
    }
    lookupAbortRef.current?.abort();
    const controller = new AbortController();
    lookupAbortRef.current = controller;

    const seq = ++lookupSeqRef.current;

    const applyLookupData = (data: PortalLookupPayload) => {
      if (!data.project) return;
      const nextProject = data.project;
      setProject(nextProject);
      lastAutoLookupRef.current = nextProject.reraId.toUpperCase();
      setSearchQuery((current) => {
        const currentInput = current.trim();
        return currentInput.length === 0 || currentInput.toUpperCase() === q.toUpperCase()
          ? nextProject.reraId
          : current;
      });
      setSearchMatches(Array.isArray(data.matches) ? data.matches : []);
      if (data.source === "maharera_public_api" && typeof data.endpointCount === "number") {
        setLookupNotice(
          `Live fetch complete — ${data.endpointCount} MahaRERA sections answered${
            typeof data.plannedCount === "number" ? ` (${data.plannedCount} API calls)` : ""
          }.`
        );
      } else if (options.auto && data.source === "maharera_captured") {
        setLookupNotice(
          `MahaRERA live refresh is unavailable right now — showing the stored snapshot from ${formatRelativeSync(nextProject.lastSyncedAt)}.`
        );
      } else {
        setLookupNotice(null);
      }
      window.history.replaceState(
        null,
        "",
        `/project/${encodeURIComponent(nextProject.reraId)}`
      );
    };

    if (!options.refresh) {
      const cached = getPortalLookupCache(q);
      if (cached) {
        setSearchError(null);
        applyLookupData(cached);
        return;
      }
    }

    setSearchLoading(true);
    setSearchMode(options.refresh ? "refresh" : options.auto ? "auto" : "lookup");
    setSearchError(null);
    try {
      const res = await fetch(
        `/api/lookup?q=${encodeURIComponent(q)}${options.refresh ? "&refresh=1" : ""}`,
        { signal: controller.signal }
      );
      const data = await res.json();
      if (seq !== lookupSeqRef.current) return;
      if (!res.ok) {
        if (options.auto) {
          setLookupNotice(
            data.message || "Live refresh is unavailable right now — showing the stored snapshot."
          );
          return;
        }
        setSearchError(data.message || "Lookup failed.");
        setSearchMatches([]);
        setLookupNotice(null);
        return;
      }
      if (data.project) {
        const payload = data as PortalLookupPayload;
        applyLookupData(payload);
        putPortalLookupCache(q, payload);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (seq === lookupSeqRef.current && !options.auto) {
        setSearchError("Network error contacting live lookup API.");
      }
    } finally {
      if (seq === lookupSeqRef.current) {
        setSearchLoading(false);
        setSearchMode(null);
      }
    }
  }

  const autoReraId = parseMahaReraNumber(searchQuery);
  useEffect(() => {
    if (!autoReraId) return;
    if (autoReraId === project.reraId.toUpperCase()) return;
    if (lastAutoLookupRef.current === autoReraId) return;
    const timer = window.setTimeout(() => {
      lastAutoLookupRef.current = autoReraId;
      void runLookup(autoReraId);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [autoReraId, project.reraId]);

  useEffect(() => {
    if (project.isSampleData) return;
    if (isSnapshotFresh(project.lastSyncedAt, Date.now(), project.fieldCompleteness)) return;
    const token = `${project.reraId}:${project.lastSyncedAt ?? ""}`;
    if (autoRefreshedRef.current === token) return;
    autoRefreshedRef.current = token;
    const timer = window.setTimeout(() => {
      void runLookup(project.reraId, { auto: true });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [project.reraId, project.lastSyncedAt, project.fieldCompleteness, project.isSampleData]);

  function handleLiveLookup(e: React.FormEvent, overrideQuery?: string) {
    e.preventDefault();
    void runLookup(overrideQuery ?? searchQuery);
  }

  useEffect(() => {
    document.title = `${project.name} (${project.reraId}) — Propcinity RERA Dossier`;
    const canonical = `/project/${encodeURIComponent(project.reraId)}`;
    if (window.location.pathname !== canonical) {
      const qs = window.location.search || "";
      window.history.replaceState(null, "", `${canonical}${qs}`);
    }
  }, [project.name, project.reraId]);

  const possession = computePossessionDelta(
    project.originalCompletionDate,
    project.revisedCompletionDate
  );
  const isPartial = project.fieldCompleteness === "partial";
  const totalUnitsKnown = !(isPartial && project.totalUnits === 0);
  const soldPct =
    project.totalUnits > 0 ? Math.round((project.soldUnits / project.totalUnits) * 100) : 0;
  const unsoldUnits = Math.max(0, project.totalUnits - project.soldUnits);
  const escalatedCount = project.complaints.filter((c) => c.isEscalated).length;
  const injunctionCount = project.litigations.filter((l) => l.injunctionPassed).length;

  function handleCopyReraId() {
    navigator.clipboard?.writeText(project.reraId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  }

  function handleShare() {
    const shareText = `${project.name} (${project.reraId}) — Propcinity RERA Dossier`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(`${shareText} — ${window.location.href}`);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1800);
    }
  }

  function handleSubscribe(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setSubError("Enter a valid email address.");
      return;
    }
    setSubError(null);
    setSubscribed(true);
    setProject((prev) => ({ ...prev, subscriberCount: prev.subscriberCount + 1 }));
  }

  const otherMatches = searchMatches
    .filter((m) => m.reraId.toUpperCase() !== project.reraId.toUpperCase())
    .slice(0, 6);

  return (
    <div className="min-h-screen bg-paper text-ink">
      {/* Propcinity Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-baseline font-display text-[22px] font-extrabold tracking-tight">
              <span className="text-ink">Prop</span>
              <span className="text-brand">cinity</span>
            </Link>
            <span className="hidden rounded-xs border border-line bg-paper px-2 py-0.5 font-mono text-[11px] font-medium text-ink-muted sm:inline-flex">
              RERA Dossier
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Switch sample project"
              value={SAMPLE_PROJECT_OPTIONS.some((p) => p.reraId === project.reraId) ? project.reraId : ""}
              onChange={(e) => {
                if (e.target.value) router.push(`/project/${e.target.value}`);
              }}
              className="rounded-xs border border-line bg-surface-raised/60 px-2.5 py-2 text-xs font-medium text-ink focus:border-brand-strong focus:bg-surface focus:outline-none"
            >
              {SAMPLE_PROJECT_OPTIONS.map((p) => (
                <option key={p.reraId} value={p.reraId}>
                  {p.name} ({p.reraId})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-xs border border-line-strong bg-surface px-3 py-2 text-xs font-semibold text-ink transition-colors hover:border-ink"
            >
              <Share2 className="h-3.5 w-3.5 text-brand-strong" />
              {copiedShare ? "Copied" : "Share"}
            </button>

            <a
              href={project.officialMahaReraUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xs bg-surface-dark px-3.5 py-2 text-xs font-semibold text-ink-inverse transition-colors hover:bg-brand-strong"
            >
              Official Portal
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        {/* Compact Any-RERA-ID Lookup Bar */}
        <section className="rounded-card border border-line bg-surface p-3.5 shadow-pc-sm">
          <form onSubmit={handleLiveLookup} className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any Maharashtra RERA number (e.g. PR1260002400020) or project name…"
                aria-label="Enter a Maharashtra RERA number or project name"
                className="w-full rounded-xs border border-line bg-surface-raised/70 py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand-strong focus:bg-surface focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searchLoading}
              className="inline-flex items-center justify-center gap-1.5 rounded-xs bg-brand-strong px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
            >
              {searchLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Fetching…
                </>
              ) : (
                "Load Dossier"
              )}
            </button>
          </form>
          {searchLoading && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-ink-muted">
              <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-brand-strong" />
              <span>
                {searchMode === "refresh" || searchMode === "auto"
                  ? "Refreshing latest statutory filings from MahaRERA's public API — usually 5–15 seconds."
                  : "Fetching every section from MahaRERA's public API — overview, construction, buildings, sales, financials, legal, professionals and complaints."}
              </span>
            </p>
          )}
          {!searchLoading && lookupNotice && (
            <p className="mt-2 text-xs font-medium text-status-success">{lookupNotice}</p>
          )}
          {searchError && <p className="mt-2 text-xs font-medium text-status-danger">{searchError}</p>}
          {otherMatches.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5 text-xs">
              <span className="text-ink-muted">Other matches:</span>
              {otherMatches.map((m) => (
                <button
                  key={m.reraId}
                  type="button"
                  onClick={(ev) => handleLiveLookup(ev, m.reraId)}
                  className="rounded-xs border border-line bg-paper px-2.5 py-0.5 font-mono text-[11px] text-ink hover:border-brand-strong hover:text-brand-strong"
                >
                  {m.name} ({m.reraId})
                </button>
              ))}
            </div>
          )}
        </section>

        {project.isSampleData && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-brand-strong/25 bg-brand-light px-4 py-2.5 text-xs text-brand-strong">
            <span>
              <strong>Preview Mode:</strong> Showing illustrative Pune project data matching the full MahaRERA statutory schema. Enter any real Maharashtra RERA number above to load the live official project dossier.
            </span>
            <span className="font-mono font-semibold">{project.reraId}</span>
          </div>
        )}

        {/* ====================================================================
            EXACT PROPCINITY RERA REGISTRATION & STATUTORY DOSSIER UNIFIED CARD
            Matches https://www.propcinity.in/projects/vtp-volare RERA Dossier
           ==================================================================== */}
        <section className="rounded-card border border-line bg-surface p-5 shadow-pc-sm sm:p-6">
          {/* Card Header */}
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div>
              <div className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-brand-strong" />
                <h1 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
                  RERA Registration &amp; Statutory Dossier
                </h1>
              </div>
              <p className="mt-1 text-sm text-ink-secondary">
                MahaRERA registration QR, construction progress, sales ledger, escrow bank, documents &amp; complaints for{" "}
                <strong className="font-semibold text-ink">{project.name}</strong>
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-brand-strong" />
                  {[project.address.locality, project.address.taluka, project.address.district]
                    .filter((v, idx, arr) => v && v !== "—" && arr.indexOf(v) === idx)
                    .join(", ")}
                  {project.address.pincode && project.address.pincode !== "—" ? ` — ${project.address.pincode}` : ""}
                </span>
                <span>·</span>
                <span>{project.builderBrand}</span>
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xs border border-line bg-paper px-2.5 py-1.5 font-mono text-xs text-ink-muted tabular-nums">
                <Users className="h-3.5 w-3.5 text-brand-strong" />
                {project.subscriberCount} watching
              </span>
            </div>
          </div>

          {/* 1. Identity & Sync Strip (Exact Propcinity Bar) */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-sm border border-line bg-paper px-4 py-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-medium text-ink-muted">RERA No.</span>
              <span className="font-mono text-sm font-semibold text-ink">{project.reraId}</span>
              <button
                type="button"
                onClick={handleCopyReraId}
                className="inline-flex items-center gap-1 rounded-xs border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink"
                title="Copy MahaRERA registration number"
              >
                {copiedId ? (
                  <>
                    <Check className="h-3 w-3 text-status-success" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>
              <StatusBadge status={project.status} />
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 text-ink-muted">
                <Clock className="h-3.5 w-3.5 text-brand-strong" />
                <span>
                  {project.trackingTier === "daily" ? "Synced daily" : "Synced"}, updated{" "}
                  <strong className="font-mono font-medium text-ink">
                    {formatRelativeSync(project.lastSyncedAt)}
                  </strong>
                </span>
              </span>
              {!project.isSampleData && (
                <button
                  type="button"
                  onClick={() => void runLookup(project.reraId, { refresh: true })}
                  disabled={searchLoading}
                  title="Refresh latest filings from MahaRERA"
                  className="inline-flex items-center gap-1 rounded-xs border border-line bg-surface px-2 py-1 text-xs font-semibold text-ink-secondary hover:border-brand-strong hover:text-brand-strong disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${
                      searchLoading && (searchMode === "refresh" || searchMode === "auto")
                        ? "animate-spin"
                        : ""
                    }`}
                  />
                  Refresh
                </button>
              )}
              <a
                href={project.officialMahaReraUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-brand-strong hover:text-brand-hover"
              >
                Official Portal
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* 2. Exact Propcinity 5-Card KPI Grid (3 cols top row + 2 cols bottom row) */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-sm border border-line bg-surface p-4">
              <p className="text-xs text-ink-muted">Timeline status</p>
              <p
                className={`mt-1.5 font-display text-lg font-bold ${
                  !possession.isKnown
                    ? "text-ink-muted"
                    : possession.isExtended
                      ? "text-status-warning"
                      : "text-status-success"
                }`}
              >
                {!possession.isKnown
                  ? "Not reported"
                  : possession.isExtended
                    ? possession.label
                    : "On Schedule"}
              </p>
              <p className="mt-1 font-mono text-xs tabular-nums text-ink-muted">
                {possession.isKnown
                  ? `Orig: ${formatDate(project.originalCompletionDate)}`
                  : "Not in public summary"}
              </p>
            </div>

            <div className="rounded-sm border border-line bg-surface p-4">
              <p className="text-xs text-ink-muted">Revised completion</p>
              <p className="mt-1.5 font-mono text-lg font-bold tabular-nums text-ink">
                {formatDate(project.revisedCompletionDate)}
              </p>
              <p className="mt-1 font-mono text-xs tabular-nums text-ink-muted">
                Reg: {formatDate(project.registrationDate)}
              </p>
            </div>

            <div className="rounded-sm border border-line bg-surface p-4">
              <p className="text-xs text-ink-muted">Total inventory</p>
              <p className="mt-1.5 font-mono text-lg font-bold tabular-nums text-ink">
                {totalUnitsKnown ? `${formatNumber(project.totalUnits)} Units` : "Not reported"}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {totalUnitsKnown
                  ? `${project.totalBuildings} building${project.totalBuildings === 1 ? "" : "s"}`
                  : "Not in public filing"}
              </p>
            </div>

            <div className="rounded-sm border border-line bg-surface p-4">
              <p className="text-xs text-ink-muted">Units sold</p>
              <p className="mt-1.5 font-mono text-lg font-bold tabular-nums text-ink">
                {totalUnitsKnown ? `${soldPct}% (${formatNumber(project.soldUnits)})` : "Not reported"}
              </p>
              <p className="mt-1 font-mono text-xs tabular-nums text-ink-muted">
                {totalUnitsKnown ? `${formatNumber(unsoldUnits)} unsold` : "Not in public filing"}
              </p>
            </div>

            <div className="rounded-sm border border-line bg-surface p-4">
              <p className="text-xs text-ink-muted">Legal &amp; complaints</p>
              <p
                className={`mt-1.5 font-display text-lg font-bold ${
                  escalatedCount > 0 || injunctionCount > 0
                    ? "text-status-danger"
                    : project.complaints.length > 0 || project.litigations.length > 0
                      ? "text-status-warning"
                      : "text-status-success"
                }`}
              >
                {project.complaints.length} Complaint{project.complaints.length === 1 ? "" : "s"},{" "}
                {project.litigations.length} Case{project.litigations.length === 1 ? "" : "s"}
              </p>
              <p className="mt-1 font-mono text-xs tabular-nums text-ink-muted">
                {project.documents.length} statutory docs
              </p>
            </div>
          </div>

          {/* 3. Exact 9-Tab Propcinity Statutory Dossier (Overview & QR -> Weekly Changelog) + N/9 Stepper */}
          <DisclosureTabs
            key={`${project.reraId}:${initialTab ?? "overview"}`}
            project={project}
            initialTab={initialTab}
          />
        </section>

        {/* Watch / Alert Strip + Statutory Disclaimer */}
        <section className="rounded-card border border-line bg-surface p-5 shadow-pc-sm">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                <Bell className="h-4 w-4 text-brand-strong" />
                {project.trackingTier === "daily"
                  ? "Watch this project for MahaRERA changes"
                  : "Watch & request tracking alerts"}
              </h2>
              <p className="mt-1 text-xs text-ink-secondary">
                Get factual email alerts when completion dates, complaints, status, or quarterly certificates change.
              </p>
            </div>

            {subscribed ? (
              <div className="inline-flex items-center gap-2 rounded-xs border border-status-success/30 bg-status-success-light px-4 py-2 text-xs font-semibold text-status-success">
                <Check className="h-4 w-4" />
                Subscribed {email} to {project.name}
              </div>
            ) : (
              <form onSubmit={handleSubscribe} className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  aria-label="Email address for project alerts"
                  className="min-w-[230px] rounded-xs border border-line bg-surface-raised/70 px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-brand-strong focus:bg-surface focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xs bg-brand-strong px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-hover"
                >
                  Watch Project
                </button>
              </form>
            )}
          </div>
          {subError && <p className="mt-2 text-xs font-medium text-status-danger">{subError}</p>}

          <p className="mt-4 border-t border-line pt-3.5 text-xs leading-relaxed text-ink-muted">
            <strong>Source &amp; Disclaimer:</strong> {project.sourceLabel}. Statutory property disclosures should always be verified directly on the official{" "}
            <a
              href={project.officialMahaReraUrl}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-brand-strong underline underline-offset-4 hover:text-brand-hover"
            >
              MahaRERA portal
            </a>
            . Propcinity displays factual public-record summaries only and does not provide legal, financial, or tax advice.
          </p>
        </section>
      </main>
    </div>
  );
}

function StatusBadge({ status }: { status: ProjectDossier["status"] }) {
  const styles: Record<ProjectDossier["status"], string> = {
    Active: "bg-status-success-light text-status-success border-status-success/30",
    Completed: "bg-brand-light text-brand-strong border-brand-strong/25",
    Lapsed: "bg-status-warning-light text-status-warning border-status-warning/30",
    "Under Abeyance": "bg-status-danger-light text-status-danger border-status-danger/30",
    Revoked: "bg-status-danger-light text-status-danger border-status-danger/30",
    "De-Registered": "bg-paper text-ink-muted border-line",
  };
  return (
    <span className={`inline-flex rounded-xs border px-2 py-0.5 text-xs font-semibold ${styles[status]}`}>
      {status}
    </span>
  );
}
