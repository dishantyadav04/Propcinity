"use client";

import { useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  FileText,
  HardHat,
  History,
  Landmark,
  QrCode,
  Scale,
  Search,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import type {
  ChangelogEvent,
  ProjectDossier,
  StatutoryDocumentRow,
} from "@/lib/rera/types";
import {
  computePossessionDelta,
  formatDate,
  formatInrCrores,
  formatNumber,
} from "@/lib/rera/format";
import { generateQrSvgPath } from "@/lib/rera/qr-svg";
import type { DisclosureTabId } from "@/lib/rera/disclosure-tabs";

export { DISCLOSURE_TAB_IDS, type DisclosureTabId } from "@/lib/rera/disclosure-tabs";

interface DisclosureTabsProps {
  project: ProjectDossier;
  initialTab?: DisclosureTabId;
}

export function DisclosureTabs({ project, initialTab }: DisclosureTabsProps) {
  const [activeTab, setActiveTab] = useState<DisclosureTabId>(initialTab ?? "overview");
  // Parents remount this component (keyed by project + initial tab) when the project changes,
  // so per-project filter state is naturally fresh without a reset effect.
  const [openBuildings, setOpenBuildings] = useState<Record<string, boolean>>({});
  const [docFilter, setDocFilter] = useState<string>("All");
  const [complaintSearch, setComplaintSearch] = useState("");
  const [complaintStatusFilter, setComplaintStatusFilter] = useState("All");
  const [selectedDate, setSelectedDate] = useState<string>("ALL");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
  const tabScrollRef = useRef<HTMLDivElement | null>(null);

  const isPartial = project.fieldCompleteness === "partial";
  const num = (value: number): string => (isPartial && !value ? "Not reported" : formatNumber(value));
  const txt = (value: string): string =>
    isPartial && (!value || value === "—") ? "Not reported" : value;

  const tabs: Array<{ id: DisclosureTabId; label: string; count?: number; icon: React.ReactNode }> = [
    { id: "overview", label: "Overview & QR", icon: <QrCode className="h-3.5 w-3.5" /> },
    { id: "construction", label: "Construction", count: project.constructionProgress.length, icon: <HardHat className="h-3.5 w-3.5" /> },
    { id: "buildings", label: "Buildings & Units", count: project.buildings.length, icon: <Building2 className="h-3.5 w-3.5" /> },
    { id: "sales", label: "Sales & Inventory", icon: <TrendingUp className="h-3.5 w-3.5" /> },
    { id: "financials", label: "Financials & Bank", icon: <Landmark className="h-3.5 w-3.5" /> },
    { id: "legal", label: "Legal & Docs", count: project.documents.length, icon: <FileText className="h-3.5 w-3.5" /> },
    { id: "professionals", label: "Professionals", count: project.professionals.length, icon: <Scale className="h-3.5 w-3.5" /> },
    { id: "complaints", label: "Complaints", count: project.complaints.length, icon: <ShieldAlert className="h-3.5 w-3.5" /> },
    { id: "changelog", label: "Weekly Changelog", count: project.changelog.length, icon: <History className="h-3.5 w-3.5" /> },
  ];

  const activeIdx = Math.max(
    0,
    tabs.findIndex((t) => t.id === activeTab)
  );
  const prevTab = activeIdx > 0 ? tabs[activeIdx - 1] : null;
  const nextTab = activeIdx < tabs.length - 1 ? tabs[activeIdx + 1] : null;

  function scrollTabs(dir: "left" | "right") {
    const el = tabScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir === "left" ? -240 : 240, behavior: "smooth" });
  }

  function selectTab(tabId: DisclosureTabId) {
    setActiveTab(tabId);
    const el = tabScrollRef.current?.querySelector(`[data-tab-id="${tabId}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
  }

  const qrSvg = useMemo(
    () => generateQrSvgPath(project.officialMahaReraUrl || `https://maharerait.maharashtra.gov.in/`),
    [project.officialMahaReraUrl]
  );

  const possession = useMemo(
    () => computePossessionDelta(project.originalCompletionDate, project.revisedCompletionDate),
    [project.originalCompletionDate, project.revisedCompletionDate]
  );

  const docCategories = ["All", "Technical", "Legal", "Approvals", "Financial", "Migrated"];

  const filteredDocs = useMemo(() => {
    if (docFilter === "All") return project.documents;
    return project.documents.filter((d) => d.category === docFilter);
  }, [project.documents, docFilter]);

  const complaintStatuses = useMemo(() => {
    const set = new Set(project.complaints.map((c) => c.status));
    return ["All", ...Array.from(set)];
  }, [project.complaints]);

  const filteredComplaints = useMemo(() => {
    return project.complaints.filter((c) => {
      const matchesStatus = complaintStatusFilter === "All" || c.status === complaintStatusFilter;
      const q = complaintSearch.trim().toLowerCase();
      const matchesQuery =
        !q ||
        c.complaintNo.toLowerCase().includes(q) ||
        c.status.toLowerCase().includes(q) ||
        c.complainantRole.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [project.complaints, complaintSearch, complaintStatusFilter]);

  const uniqueDates = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of project.changelog) {
      counts.set(ev.date, (counts.get(ev.date) || 0) + 1);
    }
    return Array.from(counts.entries());
  }, [project.changelog]);

  const filteredEvents = useMemo(() => {
    return project.changelog.filter((ev) => {
      const dateOk = selectedDate === "ALL" || ev.date === selectedDate;
      const catOk = selectedCategory === "ALL" || ev.category === selectedCategory;
      return dateOk && catOk;
    });
  }, [project.changelog, selectedDate, selectedCategory]);

  const { totalCostEst, totalCostInc, overallCostPct, avgMilestonePct } = useMemo(() => {
    const est =
      project.financials.buildingCosts.reduce((s, r) => s + r.estimatedCostInr, 0) +
      project.financials.developmentCost.estimatedCostInr;
    const inc =
      project.financials.buildingCosts.reduce((s, r) => s + r.costIncurredInr, 0) +
      project.financials.developmentCost.costIncurredInr;
    const costPct = est > 0 ? Math.round((inc / est) * 1000) / 10 : 0;
    const milestonePct =
      project.constructionProgress.length > 0
        ? Math.round(
            (project.constructionProgress.reduce((s, b) => s + b.overallMilestonePct, 0) /
              project.constructionProgress.length) *
              10
          ) / 10
        : 0;
    return {
      totalCostEst: est,
      totalCostInc: inc,
      overallCostPct: costPct,
      avgMilestonePct: milestonePct,
    };
  }, [project.financials, project.constructionProgress]);

  const escalatedCount = project.complaints.filter((c) => c.isEscalated).length;
  const injunctionCount = project.litigations.filter((l) => l.injunctionPassed).length;

  // Deterministic "What this means for your home loan" buyer notes (Propcinity Overview & QR style)
  const loanChecks = useMemo(() => {
    const items: Array<{ badge: "Check" | "Note" | "Clear"; tone: "warn" | "danger" | "ok" | "neutral"; text: string }> = [];
    if (possession.isKnown && possession.isExtended) {
      items.push({
        badge: "Check",
        tone: "warn",
        text: `Possession timeline has been extended (${possession.label}: ${formatDate(project.originalCompletionDate)} → ${formatDate(project.revisedCompletionDate)}). Confirm pre-EMI / subvention dates with your bank.`,
      });
    } else if (possession.isKnown) {
      items.push({
        badge: "Clear",
        tone: "ok",
        text: `Completion target (${formatDate(project.revisedCompletionDate)}) is on original MahaRERA schedule.`,
      });
    }
    if (project.financials.encumbrances.length > 0) {
      items.push({
        badge: "Check",
        tone: "warn",
        text: `${project.financials.encumbrances.length} project-level lender encumbrance / CERSAI charge declared. Ensure an individual flat NOC is obtained from the project lender before disbursement.`,
      });
    } else {
      items.push({
        badge: "Note",
        tone: "neutral",
        text: `No project-level financial encumbrances declared in the latest MahaRERA snapshot. Designated escrow bank: ${project.financials.designatedBank.bankName || "Not reported"}.`,
      });
    }
    if (project.complaints.length > 0 || project.litigations.length > 0) {
      items.push({
        badge: "Check",
        tone: escalatedCount > 0 || injunctionCount > 0 ? "danger" : "warn",
        text: `${project.complaints.length} MahaRERA complaint(s)${escalatedCount > 0 ? ` (${escalatedCount} escalated)` : ""} and ${project.litigations.length} court case(s)${injunctionCount > 0 ? ` (${injunctionCount} injunction)` : ""} appear on record. Review orders before booking.`,
      });
    } else {
      items.push({
        badge: "Clear",
        tone: "ok",
        text: "No MahaRERA complaints or disclosed court litigations on record in the current filing.",
      });
    }
    return items;
  }, [possession, project, escalatedCount, injunctionCount]);

  return (
    <div id="section-disclosures" className="mt-5">
      {/* Propcinity 9-Tab Scrollable Bar with < / > Controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => scrollTabs("left")}
          aria-label="Scroll tabs left"
          className="hidden h-9 w-8 shrink-0 items-center justify-center rounded-xs border border-line bg-surface text-ink-secondary transition-colors hover:border-line-strong hover:text-ink sm:inline-flex"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div
          ref={tabScrollRef}
          role="tablist"
          aria-label="RERA Statutory Dossier sections"
          className="flex flex-1 items-center gap-2 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                data-tab-id={tab.id}
                role="tab"
                aria-selected={selected}
                type="button"
                onClick={() => selectTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xs border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  selected
                    ? "border-surface-dark bg-surface-dark text-white shadow-pc-sm"
                    : "border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {typeof tab.count === "number" && (
                  <span
                    className={`rounded-[4px] px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                      selected ? "bg-white/15 text-white" : "bg-paper text-ink-muted"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => scrollTabs("right")}
          aria-label="Scroll tabs right"
          className="hidden h-9 w-8 shrink-0 items-center justify-center rounded-xs border border-line bg-surface text-ink-secondary transition-colors hover:border-line-strong hover:text-ink sm:inline-flex"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Tab Content Area */}
      <div className="mt-5">
        {/* 1. OVERVIEW & QR */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* RERA Registration & Verification QR — Exact Propcinity VTP Volare Block */}
            <div>
              <h3 className="mb-3 font-display text-sm font-bold text-ink">
                RERA registration &amp; verification QR
              </h3>
              <div className="inline-flex w-full max-w-md flex-wrap items-center gap-4 rounded-sm border border-line bg-paper p-4">
                <div className="rounded-xs border border-line bg-surface p-2 shadow-pc-sm">
                  <svg
                    viewBox={`-2 -2 ${qrSvg.size + 4} ${qrSvg.size + 4}`}
                    className="h-24 w-24"
                    role="img"
                    aria-label={`Verification QR code for ${project.reraId}`}
                  >
                    <rect x="-2" y="-2" width={qrSvg.size + 4} height={qrSvg.size + 4} fill="#ffffff" />
                    <path d={qrSvg.path} fill="#161513" />
                  </svg>
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-xs text-ink-muted">RERA No.</p>
                  <p className="font-mono text-sm font-bold text-ink">{project.reraId}</p>
                  <a
                    href={project.officialMahaReraUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-brand-strong hover:text-brand-hover"
                  >
                    Verify on portal
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </div>

            {/* Promoter & Filing Identity + Land Area, FSI & Boundaries */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-sm border border-line bg-surface p-4">
                <h3 className="mb-3 font-display text-sm font-bold text-ink">
                  Promoter &amp; filing identity
                </h3>
                <dl className="divide-y divide-line text-sm">
                  <KvRow label="Project name" value={project.name} />
                  <KvRow label="Promoter entity" value={project.promoterRawName} />
                  <KvRow label="Builder group" value={project.builderBrand} />
                  <KvRow label="Project type" value={project.projectType} />
                  <KvRow label="MahaRERA status" value={project.mahareraCurrentStatus} />
                  <KvRow label="Registration date" value={formatDate(project.registrationDate)} mono />
                  <KvRow label="Original completion" value={formatDate(project.originalCompletionDate)} mono />
                  <KvRow label="Revised completion" value={formatDate(project.revisedCompletionDate)} mono />
                  <KvRow label="Acknowledgement no." value={project.acknowledgementNo} mono />
                </dl>
              </div>

              <div className="rounded-sm border border-line bg-surface p-4">
                <h3 className="mb-3 font-display text-sm font-bold text-ink">
                  Land area, FSI &amp; boundaries
                </h3>
                <dl className="divide-y divide-line text-sm">
                  <KvRow label="Planning authority (ULB)" value={txt(project.land.ulbType)} />
                  <KvRow label="Plot / Survey no." value={txt(project.land.plotNumber)} />
                  <KvRow label="Total land area (sq.m)" value={num(project.land.landAreaSqm)} mono />
                  <KvRow label="Permissible FSI (sq.m)" value={num(project.land.totalPermissibleFsiSqm)} mono />
                  <KvRow label="Proposed built-up (sq.m)" value={num(project.land.proposedBuiltUpAreaSqm)} mono />
                  <KvRow
                    label="Site address"
                    value={txt(
                      [project.address.addressLine, project.address.locality, project.address.taluka, project.address.district, project.address.pincode]
                        .filter((v) => v && v !== "—")
                        .join(", ")
                    )}
                  />
                  <KvRow
                    label="Boundaries (N / S / E / W)"
                    value={`${txt(project.boundaries.north)} · ${txt(project.boundaries.south)} · ${txt(project.boundaries.east)} · ${txt(project.boundaries.west)}`}
                  />
                  <KvRow
                    label="Geo-tagging"
                    value={
                      project.geo.isValid && project.geo.latitude !== null && project.geo.longitude !== null
                        ? `${project.geo.latitude.toFixed(6)}, ${project.geo.longitude.toFixed(6)}`
                        : "Not reported"
                    }
                    mono={project.geo.isValid}
                  />
                </dl>
              </div>
            </div>

            {/* What this means for your home loan — Propcinity callout block */}
            <div className="rounded-sm border border-line bg-paper p-4">
              <h3 className="mb-3 font-display text-sm font-bold text-ink">
                What this means for your home loan &amp; due diligence
              </h3>
              <div className="space-y-2.5">
                {loanChecks.map((item, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 text-sm">
                    <span
                      className={`mt-0.5 shrink-0 rounded-xs border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                        item.tone === "danger"
                          ? "border-status-danger/30 bg-status-danger-light text-status-danger"
                          : item.tone === "warn"
                            ? "border-status-warning/30 bg-status-warning-light text-status-warning"
                            : item.tone === "ok"
                              ? "border-status-success/30 bg-status-success-light text-status-success"
                              : "border-line bg-surface text-ink-secondary"
                      }`}
                    >
                      {item.badge}
                    </span>
                    <p className="text-ink-secondary">{item.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 2. CONSTRUCTION — Exact Propcinity VTP Volare Tower Accordions */}
        {activeTab === "construction" && (
          <div className="space-y-3">
            {project.constructionProgress.length === 0 ? (
              <EmptySectionCard
                section="Construction Progress (Form 1)"
                description="Quarterly building-level construction milestones certified by the project architect were not reported in MahaRERA's public API response for this project."
                isPartial={isPartial}
              />
            ) : (
              project.constructionProgress.map((b, bIdx) => {
                const bKey = `${b.buildingName}-${b.wingName}-${bIdx}`;
                const isOpen = bIdx === 0 ? openBuildings[bKey] !== false : !!openBuildings[bKey];
                return (
                  <div key={bKey} className="overflow-hidden rounded-sm border border-line bg-surface">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenBuildings((prev) => ({
                          ...prev,
                          [bKey]: !isOpen,
                        }))
                      }
                      className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition-colors hover:bg-paper/50"
                    >
                      <div>
                        <p className="font-display text-base font-bold text-ink">
                          {b.buildingName}
                          {b.wingName && b.wingName !== b.buildingName && (
                            <span className="ml-1.5 font-sans text-xs font-normal text-ink-muted">
                              ({b.wingName})
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          Architect: {b.architectName}
                          {b.architectCoaNo && b.architectCoaNo !== "—" ? ` (${b.architectCoaNo})` : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="hidden flex-col items-end gap-1.5 sm:flex">
                          <div className="flex w-36 items-center justify-between text-xs">
                            <span className="text-ink-muted">Progress</span>
                            <span className="font-mono font-semibold tabular-nums text-brand-strong">
                              {b.overallMilestonePct}%
                            </span>
                          </div>
                          <div className="h-2 w-36 overflow-hidden rounded-full bg-surface-raised">
                            <div
                              className={`h-full rounded-full ${
                                b.overallMilestonePct >= 80 ? "bg-status-success" : "bg-brand-strong"
                              }`}
                              style={{ width: `${b.overallMilestonePct}%` }}
                            />
                          </div>
                        </div>
                        <span className="font-mono text-sm font-semibold tabular-nums text-brand-strong sm:hidden">
                          {b.overallMilestonePct}%
                        </span>
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4 text-ink-muted" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-ink-muted" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="border-t border-line bg-paper/70 px-4 py-3.5">
                        {b.activities.length === 0 ? (
                          <p className="text-xs text-ink-muted">
                            No granular activity checklist reported for this building.
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {b.activities.map((act, actIdx) => (
                              <div
                                key={`${bKey}-${act.activityName}-${actIdx}`}
                                className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <span className="text-sm text-ink">{act.activityName}</span>
                                <div className="flex items-center gap-3">
                                  <div className="h-1.5 w-32 overflow-hidden rounded-full bg-surface-raised">
                                    <div
                                      className="h-full rounded-full bg-brand-strong"
                                      style={{ width: `${act.percentComplete}%` }}
                                    />
                                  </div>
                                  <span className="w-12 text-right font-mono text-xs font-semibold tabular-nums text-ink">
                                    {act.percentComplete}%
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* 3. BUILDINGS & UNITS */}
        {activeTab === "buildings" && (
          <div className="space-y-6">
            {project.buildings.length === 0 && project.floorSummary.length === 0 ? (
              <EmptySectionCard
                section="Buildings & Units"
                description="Building wings, sanctioned/habitable floor counts, unit inventory, and parking are published in the MahaRERA public disclosures."
                isPartial={isPartial}
              />
            ) : (
              <>
                <div>
                  <h3 className="mb-3 font-display text-sm font-bold text-ink">
                    Building &amp; Wing Unit Summary
                  </h3>
                  <div className="overflow-x-auto rounded-sm border border-line">
                    <table className="min-w-full divide-y divide-line text-left text-sm">
                      <thead className="bg-paper text-xs font-medium text-ink-muted">
                        <tr>
                          <th className="px-4 py-2.5">Building</th>
                          <th className="px-4 py-2.5">Wing</th>
                          <th className="px-4 py-2.5 text-right">Proposed Floors</th>
                          <th className="px-4 py-2.5 text-right">Sanctioned</th>
                          <th className="px-4 py-2.5 text-right">Habitable</th>
                          <th className="px-4 py-2.5 text-right">Residential</th>
                          <th className="px-4 py-2.5 text-right">Non-Res</th>
                          <th className="px-4 py-2.5 text-right">Total Units</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line bg-surface tabular-nums">
                        {project.buildings.map((b, bIdx) => (
                          <tr key={`${b.buildingName}-${b.wingName}-${bIdx}`}>
                            <td className="px-4 py-2.5 font-semibold text-ink">{b.buildingName}</td>
                            <td className="px-4 py-2.5 text-ink-muted">{b.wingName}</td>
                            <td className="px-4 py-2.5 text-right font-mono">{b.floorsProposed}</td>
                            <td className="px-4 py-2.5 text-right font-mono">{b.floorsSanctioned}</td>
                            <td className="px-4 py-2.5 text-right font-mono">{b.floorsHabitable}</td>
                            <td className="px-4 py-2.5 text-right font-mono">{formatNumber(b.residentialUnits)}</td>
                            <td className="px-4 py-2.5 text-right font-mono">{formatNumber(b.nonResidentialUnits)}</td>
                            <td className="px-4 py-2.5 text-right font-mono font-semibold text-ink">{formatNumber(b.totalUnits)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {project.floorSummary.length > 0 && (
                  <div>
                    <h3 className="mb-3 font-display text-sm font-bold text-ink">
                      Floor Summary by Floor Type
                    </h3>
                    <div className="overflow-x-auto rounded-sm border border-line">
                      <table className="min-w-full divide-y divide-line text-left text-sm">
                        <thead className="bg-paper text-xs font-medium text-ink-muted">
                          <tr>
                            <th className="px-4 py-2.5">Building</th>
                            <th className="px-4 py-2.5">Floor Type</th>
                            <th className="px-4 py-2.5 text-right">Total</th>
                            <th className="px-4 py-2.5 text-right">Sold</th>
                            <th className="px-4 py-2.5 text-right">Unsold</th>
                            <th className="px-4 py-2.5 text-right">Booked</th>
                            <th className="px-4 py-2.5 text-right">Mortgaged</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line bg-surface tabular-nums">
                          {project.floorSummary.map((f, idx) => (
                            <tr key={idx}>
                              <td className="px-4 py-2.5 font-medium text-ink">{f.buildingName} ({f.wingName})</td>
                              <td className="px-4 py-2.5 text-ink-muted">{f.floorType}</td>
                              <td className="px-4 py-2.5 text-right font-mono">{formatNumber(f.total)}</td>
                              <td className="px-4 py-2.5 text-right font-mono font-medium text-status-success">{formatNumber(f.sold)}</td>
                              <td className="px-4 py-2.5 text-right font-mono">{formatNumber(f.unsold)}</td>
                              <td className="px-4 py-2.5 text-right font-mono">{formatNumber(f.booked)}</td>
                              <td className="px-4 py-2.5 text-right font-mono">{formatNumber(f.mortgaged)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {project.parking.length > 0 && (
                  <div>
                    <h3 className="mb-3 font-display text-sm font-bold text-ink">
                      Declared Parking Allocation
                    </h3>
                    <div className="overflow-x-auto rounded-sm border border-line">
                      <table className="min-w-full divide-y divide-line text-left text-sm">
                        <thead className="bg-paper text-xs font-medium text-ink-muted">
                          <tr>
                            <th className="px-4 py-2.5">Building</th>
                            <th className="px-4 py-2.5">Type</th>
                            <th className="px-4 py-2.5 text-right">2-Wheeler</th>
                            <th className="px-4 py-2.5 text-right">4-Wheeler</th>
                            <th className="px-4 py-2.5 text-right">Visitor</th>
                            <th className="px-4 py-2.5 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line bg-surface tabular-nums">
                          {project.parking.map((pk, idx) => (
                            <tr key={idx}>
                              <td className="px-4 py-2.5 font-medium text-ink">{pk.buildingName}</td>
                              <td className="px-4 py-2.5 text-ink-muted">{pk.parkingType}</td>
                              <td className="px-4 py-2.5 text-right font-mono">{formatNumber(pk.twoWheelerTotal)}</td>
                              <td className="px-4 py-2.5 text-right font-mono">{formatNumber(pk.fourWheelerTotal)}</td>
                              <td className="px-4 py-2.5 text-right font-mono">{formatNumber(pk.visitorParking)}</td>
                              <td className="px-4 py-2.5 text-right font-mono font-semibold text-ink">{formatNumber(pk.totalParking)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* 4. SALES & INVENTORY — Exact Propcinity VTP Volare Table */}
        {activeTab === "sales" && (
          <div className="space-y-5">
            {project.sales.length === 0 ? (
              <EmptySectionCard
                section="Sales & Inventory"
                description="Sold, booked, unsold, mortgaged, and rehab unit breakdowns come from the MahaRERA public disclosures."
                isPartial={isPartial}
              />
            ) : (
              <div className="overflow-x-auto rounded-sm border border-line">
                <table className="min-w-full divide-y divide-line text-left text-sm">
                  <thead className="bg-paper text-xs font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-3">Building</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3 text-right">Sold</th>
                      <th className="px-4 py-3 text-right">Unsold</th>
                      <th className="px-4 py-3 text-right">Booked</th>
                      <th className="px-4 py-3 text-right">Mortgaged</th>
                      <th className="px-4 py-3 text-right">Sold %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line bg-surface tabular-nums">
                    {project.sales.map((s, sIdx) => {
                      const pct = s.total > 0 ? Math.round((s.sold / s.total) * 100) : 0;
                      return (
                        <tr key={`${s.buildingName}-${sIdx}`}>
                          <td className="px-4 py-3 font-semibold text-ink">{s.buildingName}</td>
                          <td className="px-4 py-3 text-right font-mono text-ink">{formatNumber(s.total)}</td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-status-success">{formatNumber(s.sold)}</td>
                          <td className="px-4 py-3 text-right font-mono text-ink-secondary">{formatNumber(s.unsold)}</td>
                          <td className="px-4 py-3 text-right font-mono text-ink-secondary">{formatNumber(s.booked)}</td>
                          <td className="px-4 py-3 text-right font-mono text-ink-secondary">{formatNumber(s.mortgaged)}</td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-brand-strong">{pct}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* 5. FINANCIALS & BANK */}
        {activeTab === "financials" && (
          <div className="space-y-6">
            {isPartial && project.financials.buildingCosts.length === 0 && totalCostEst === 0 ? (
              <EmptySectionCard
                section="Financials, Costs & Designated Bank"
                description="Form 2/3 cost estimates, incurred expenditure, designated RERA bank details, and CERSAI encumbrances are published in the MahaRERA public disclosures."
                isPartial={isPartial}
              />
            ) : (
              <>
                <div className="flex flex-col gap-3 rounded-sm border border-line bg-paper p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-brand-strong">
                      Cost Utilization vs. Construction Milestones
                    </p>
                    <p className="mt-1 text-sm text-ink">
                      Declared cost incurred is <strong className="font-mono tabular-nums">{overallCostPct}%</strong> (
                      {formatInrCrores(totalCostInc)} of {formatInrCrores(totalCostEst)}) compared against{" "}
                      <strong className="font-mono tabular-nums">{avgMilestonePct}%</strong> average physical milestone completion.
                    </p>
                  </div>
                  <span className="shrink-0 rounded-xs border border-line bg-surface px-3 py-1 font-mono text-xs text-ink-muted">
                    Certified by {project.financials.engineerName}
                  </span>
                </div>

                <div>
                  <h3 className="mb-3 font-display text-sm font-bold text-ink">
                    Building-wise Cost Estimation (Form 2 / Form 3)
                  </h3>
                  <div className="overflow-x-auto rounded-sm border border-line">
                    <table className="min-w-full divide-y divide-line text-left text-sm">
                      <thead className="bg-paper text-xs font-medium text-ink-muted">
                        <tr>
                          <th className="px-4 py-2.5">Scope / Building</th>
                          <th className="px-4 py-2.5 text-right">Estimated</th>
                          <th className="px-4 py-2.5 text-right">Incurred</th>
                          <th className="px-4 py-2.5 text-right">Balance</th>
                          <th className="px-4 py-2.5 text-right">Work Done %</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line bg-surface tabular-nums">
                        {project.financials.buildingCosts.map((c, cIdx) => (
                          <tr key={`${c.buildingName}-${cIdx}`}>
                            <td className="px-4 py-2.5 font-medium text-ink">{c.buildingName}</td>
                            <td className="px-4 py-2.5 text-right font-mono">{formatInrCrores(c.estimatedCostInr)}</td>
                            <td className="px-4 py-2.5 text-right font-mono">{formatInrCrores(c.costIncurredInr)}</td>
                            <td className="px-4 py-2.5 text-right font-mono">{formatInrCrores(c.balanceCostInr)}</td>
                            <td className="px-4 py-2.5 text-right font-mono font-semibold text-brand-strong">{c.workDonePct.toFixed(1)}%</td>
                          </tr>
                        ))}
                        <tr className="bg-paper/70 font-medium">
                          <td className="px-4 py-2.5 text-ink">Common Development &amp; Infrastructure</td>
                          <td className="px-4 py-2.5 text-right font-mono">{formatInrCrores(project.financials.developmentCost.estimatedCostInr)}</td>
                          <td className="px-4 py-2.5 text-right font-mono">{formatInrCrores(project.financials.developmentCost.costIncurredInr)}</td>
                          <td className="px-4 py-2.5 text-right font-mono">{formatInrCrores(project.financials.developmentCost.balanceCostInr)}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold text-brand-strong">{project.financials.developmentCost.workDonePct.toFixed(1)}%</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  <div className="rounded-sm border border-line bg-surface p-4">
                    <h3 className="mb-3 font-display text-sm font-bold text-ink">
                      Designated 70% RERA escrow bank
                    </h3>
                    <dl className="space-y-2 text-sm">
                      <div>
                        <dt className="text-xs text-ink-muted">Bank &amp; Branch</dt>
                        <dd className="font-semibold text-ink">
                          {project.financials.designatedBank.bankName} — {project.financials.designatedBank.branchName}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-ink-muted">Branch Address</dt>
                        <dd className="text-ink-secondary">{project.financials.designatedBank.bankAddress}</dd>
                      </div>
                      <p className="pt-1 text-xs text-ink-muted">{project.financials.designatedBank.accountStatusNote}</p>
                    </dl>
                  </div>

                  <div className="rounded-sm border border-line bg-surface p-4">
                    <h3 className="mb-3 font-display text-sm font-bold text-ink">
                      Declared encumbrances / charges
                    </h3>
                    {project.financials.encumbrances.length === 0 ? (
                      <p className="text-sm text-ink-muted">No financial encumbrances declared in current snapshot.</p>
                    ) : (
                      <div className="space-y-3">
                        {project.financials.encumbrances.map((e, idx) => (
                          <div key={idx} className="rounded-sm border border-line bg-paper p-3 text-sm">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-ink">{e.lenderName}</span>
                              <span className="rounded-xs border border-status-warning/30 bg-status-warning-light px-2 py-0.5 text-xs font-semibold text-status-warning">
                                {e.cersaiDeclared ? "CERSAI Declared" : "Encumbrance Declared"}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-ink-muted">Trustee: {e.trusteeName}</p>
                            <p className="mt-1 text-xs text-ink-secondary">{e.assetDetails}</p>
                            <p className="mt-1 font-mono text-[11px] text-ink-muted">Filed: {formatDate(e.uploadDate)}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* 6. LEGAL & DOCS */}
        {activeTab === "legal" && (
          <div className="space-y-6">
            <div>
              <h3 className="mb-3 font-display text-sm font-bold text-ink">
                Disclosed litigations ({project.litigations.length})
              </h3>
              {project.litigations.length === 0 ? (
                <div className="rounded-sm border border-line bg-paper p-4 text-sm text-ink-muted">
                  No court litigations declared by the promoter in the latest filing.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-sm border border-line">
                  <table className="min-w-full divide-y divide-line text-left text-sm">
                    <thead className="bg-paper text-xs font-medium text-ink-muted">
                      <tr>
                        <th className="px-4 py-2.5">#</th>
                        <th className="px-4 py-2.5">Court</th>
                        <th className="px-4 py-2.5">Division / Bench</th>
                        <th className="px-4 py-2.5">City</th>
                        <th className="px-4 py-2.5">Case No</th>
                        <th className="px-4 py-2.5">Year</th>
                        <th className="px-4 py-2.5">Interim Order / Injunction</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line bg-surface tabular-nums">
                      {project.litigations.map((l, idx) => (
                        <tr key={l.id}>
                          <td className="px-4 py-2.5 font-mono text-ink-muted">{idx + 1}</td>
                          <td className="px-4 py-2.5 font-medium text-ink">{l.courtName}</td>
                          <td className="px-4 py-2.5 text-ink-muted">{l.divisionBench}</td>
                          <td className="px-4 py-2.5 text-ink-secondary">{l.city}</td>
                          <td className="px-4 py-2.5 font-mono text-xs text-ink">{l.caseNumber}</td>
                          <td className="px-4 py-2.5 font-mono">{l.year}</td>
                          <td className="px-4 py-2.5">
                            {l.injunctionPassed ? (
                              <span className="inline-flex rounded-xs border border-status-danger/30 bg-status-danger-light px-2 py-0.5 text-xs font-semibold text-status-danger">
                                Yes — Verify Order
                              </span>
                            ) : (
                              <span className="inline-flex rounded-xs border border-line bg-paper px-2 py-0.5 text-xs text-ink-muted">
                                None reported
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <h3 className="font-display text-sm font-bold text-ink">
                  Statutory documents ({filteredDocs.length})
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {docCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setDocFilter(cat)}
                      className={`rounded-xs px-3 py-1 text-xs font-semibold transition-colors ${
                        docFilter === cat
                          ? "bg-surface-dark text-white"
                          : "border border-line bg-paper text-ink-muted hover:border-line-strong hover:text-ink"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-sm border border-line">
                <table className="min-w-full divide-y divide-line text-left text-sm">
                  <thead className="bg-paper text-xs font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Document</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5">Description &amp; UDIN</th>
                      <th className="px-4 py-2.5">Upload Date</th>
                      <th className="px-4 py-2.5 text-right">Verification</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line bg-surface">
                    {filteredDocs.map((doc: StatutoryDocumentRow) => (
                      <tr key={doc.id}>
                        <td className="px-4 py-2.5">
                          <div className="flex items-start gap-2">
                            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-brand-strong" />
                            <div>
                              <p className="font-medium text-ink">{doc.documentName}</p>
                              <p className="font-mono text-xs text-ink-muted">{doc.fileName}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="rounded-xs border border-line bg-paper px-2 py-0.5 font-mono text-[11px] font-medium text-ink-muted">
                            {doc.category}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-ink-muted">
                          <p>{doc.description}</p>
                          {doc.udinNumber && (
                            <p className="mt-0.5 font-mono text-[11px] text-ink">UDIN: {doc.udinNumber}</p>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-ink-muted">
                          {formatDate(doc.uploadDate)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <a
                            href={project.officialMahaReraUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-semibold text-brand-strong underline-offset-4 hover:text-brand-hover hover:underline"
                          >
                            Verify on MahaRERA
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 7. PROFESSIONALS */}
        {activeTab === "professionals" && (
          <div className="space-y-6">
            <div className="rounded-sm border border-line bg-paper p-4">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                Registered Promoter Entity
              </p>
              <p className="mt-1 font-display text-base font-bold text-ink">{project.promoterRawName}</p>
              <p className="mt-0.5 text-sm text-ink-secondary">
                {project.promoterOrgType} · {project.promoterAddress}
              </p>
            </div>

            <div>
              <h3 className="mb-3 font-display text-sm font-bold text-ink">
                Project professionals &amp; registered agents
              </h3>
              {project.professionals.length === 0 ? (
                <EmptySectionCard
                  section="Project Professionals & Agents"
                  description="Architects, Engineers, Chartered Accountants, and Registered Real Estate Agents are listed in the MahaRERA public disclosures."
                  isPartial={isPartial}
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {project.professionals.map((pr, idx) => (
                    <div key={idx} className="rounded-sm border border-line bg-surface p-4">
                      <span className="rounded-xs border border-brand-strong/20 bg-brand-light px-2 py-0.5 font-mono text-[11px] font-semibold text-brand-strong">
                        {pr.role}
                      </span>
                      <p className="mt-2 font-semibold text-ink">{pr.entityName}</p>
                      <p className="text-sm text-ink-secondary">
                        {pr.name}
                        {pr.designation ? ` · ${pr.designation}` : ""}
                      </p>
                      <p className="mt-2 font-mono text-xs text-ink-muted">Reg / License: {pr.registrationNo}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-3 font-display text-sm font-bold text-ink">
                SRO memberships
              </h3>
              {project.sroMemberships.length === 0 ? (
                <p className="text-sm text-ink-muted">No SRO membership records declared.</p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {project.sroMemberships.map((sro, idx) => (
                    <div key={idx} className="rounded-sm border border-line bg-surface p-4 text-sm">
                      <p className="font-semibold text-ink">{sro.sroBody}</p>
                      <p className="mt-1 font-mono text-xs text-ink-muted">
                        Membership No: {sro.membershipNo} {sro.lifetime ? "· Lifetime" : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 8. COMPLAINTS */}
        {activeTab === "complaints" && (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative max-w-md flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <input
                  type="text"
                  value={complaintSearch}
                  onChange={(e) => setComplaintSearch(e.target.value)}
                  placeholder="Filter by complaint number, status, or role..."
                  className="w-full rounded-xs border border-line bg-surface-raised/60 py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand-strong focus:bg-surface focus:outline-none"
                />
              </div>
              <select
                value={complaintStatusFilter}
                onChange={(e) => setComplaintStatusFilter(e.target.value)}
                aria-label="Filter complaints by status"
                className="rounded-xs border border-line bg-surface-raised/60 px-3 py-2 text-sm text-ink focus:border-brand-strong focus:bg-surface focus:outline-none"
              >
                {complaintStatuses.map((st) => (
                  <option key={st} value={st}>
                    {st === "All" ? "All Statuses" : st}
                  </option>
                ))}
              </select>
            </div>

            {filteredComplaints.length === 0 ? (
              <div className="rounded-sm border border-line bg-paper p-6 text-center text-sm text-ink-muted">
                No complaints match the current filter.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-sm border border-line">
                <table className="min-w-full divide-y divide-line text-left text-sm">
                  <thead className="bg-paper text-xs font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Complaint No.</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">Filed by</th>
                      <th className="px-4 py-2.5">Filed date</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line bg-surface tabular-nums">
                    {filteredComplaints.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold text-ink">{c.complaintNo}</td>
                        <td className="px-4 py-2.5 text-xs text-ink-secondary">{c.complaintType}</td>
                        <td className="px-4 py-2.5 text-xs text-ink-muted">{c.complainantRole}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-ink-muted">{formatDate(c.filingDate)}</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex rounded-xs border px-2 py-0.5 text-xs font-semibold ${
                              c.isEscalated
                                ? "border-status-danger/30 bg-status-danger-light text-status-danger"
                                : c.status.includes("Order Approved")
                                  ? "border-status-success/30 bg-status-success-light text-status-success"
                                  : "border-status-warning/30 bg-status-warning-light text-status-warning"
                            }`}
                          >
                            {c.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-ink-muted">
              Individual buyer names are redacted by default in accordance with DPDP data-minimization principles. Verify complete order PDFs on MahaRERA.
            </p>
          </div>
        )}

        {/* 9. WEEKLY CHANGELOG — Exact Propcinity VTP Volare Event Cards */}
        {activeTab === "changelog" && (
          <div className="space-y-4">
            {project.changelog.length === 0 ? (
              <div className="rounded-sm border border-line bg-paper p-5 text-sm text-ink-muted">
                No snapshot diffs recorded yet for this project. Watch this project below to track future filings.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {["ALL", "TIMELINE", "STATUS", "LEGAL", "CONSTRUCTION", "DOCUMENTS", "INVENTORY"].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`rounded-xs px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                          selectedCategory === cat
                            ? "bg-surface-dark text-white"
                            : "border border-line bg-paper text-ink-muted hover:border-line-strong hover:text-ink"
                        }`}
                      >
                        {cat === "ALL" ? `All (${project.changelog.length})` : cat}
                      </button>
                    ))}
                  </div>
                  {uniqueDates.length > 1 && (
                    <select
                      aria-label="Filter changelog by date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="rounded-xs border border-line bg-surface-raised/60 px-2.5 py-1.5 font-mono text-xs text-ink focus:border-brand-strong focus:bg-surface focus:outline-none"
                    >
                      <option value="ALL">All Dates</option>
                      {uniqueDates.slice(0, 12).map(([date, count]) => (
                        <option key={date} value={date}>
                          {formatDate(date)} ({count})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="space-y-3">
                  {filteredEvents.map((ev: ChangelogEvent) => {
                    const expanded = expandedEventId === ev.id;
                    const badgeTone =
                      ev.severity === "critical" || ev.category === "LEGAL"
                        ? "border-status-danger/30 bg-status-danger-light text-status-danger"
                        : ev.severity === "warning" || ev.category === "TIMELINE" || ev.category === "STATUS"
                          ? "border-status-warning/30 bg-status-warning-light text-status-warning"
                          : "border-line bg-paper text-ink-secondary";
                    return (
                      <div
                        key={ev.id}
                        className="rounded-sm border border-line bg-surface p-4 transition-colors hover:border-line-strong"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedEventId(expanded ? null : ev.id)}
                          className="flex w-full flex-col gap-2 text-left sm:flex-row sm:items-start sm:justify-between"
                        >
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span
                                className={`rounded-xs border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${badgeTone}`}
                              >
                                {ev.category}
                              </span>
                              <p className="text-sm font-semibold text-ink">{ev.summary}</p>
                            </div>
                            {ev.previousValue && ev.newValue && (
                              <p className="inline-flex items-center gap-1.5 font-mono text-xs text-ink-muted">
                                <span>{ev.previousValue}</span>
                                <ArrowRight className="h-3 w-3 text-brand-strong" />
                                <span className="font-semibold text-ink">{ev.newValue}</span>
                              </p>
                            )}
                          </div>

                          <span className="shrink-0 font-mono text-xs text-ink-muted">
                            {formatDate(ev.date)}
                          </span>
                        </button>

                        {expanded && ev.details && ev.details.length > 0 && (
                          <div className="mt-3 rounded-xs border border-line bg-paper p-3 text-xs">
                            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                              {ev.details.map((d, i) => (
                                <div key={i}>
                                  <dt className="text-ink-muted">{d.label}</dt>
                                  <dd className="font-medium text-ink">{d.value}</dd>
                                </div>
                              ))}
                            </dl>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Exact Propcinity Dossier Footer Stepper (< Prev | N / 9 | Next >) */}
      <div className="mt-6 flex items-center justify-between border-t border-line pt-4 text-xs">
        <div>
          {prevTab ? (
            <button
              type="button"
              onClick={() => selectTab(prevTab.id)}
              className="inline-flex items-center gap-1 font-semibold text-ink-secondary hover:text-ink"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              {prevTab.label}
            </button>
          ) : (
            <span className="text-ink-muted/50">—</span>
          )}
        </div>
        <span className="font-mono text-xs text-ink-muted">
          {activeIdx + 1} / {tabs.length}
        </span>
        <div>
          {nextTab ? (
            <button
              type="button"
              onClick={() => selectTab(nextTab.id)}
              className="inline-flex items-center gap-1 font-semibold text-brand-strong hover:text-brand-hover"
            >
              {nextTab.label}
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <span className="text-ink-muted/50">—</span>
          )}
        </div>
      </div>
    </div>
  );
}

function KvRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 first:pt-0 last:pb-0">
      <dt className="shrink-0 text-xs text-ink-muted">{label}</dt>
      <dd className={`text-right text-xs font-medium text-ink ${mono ? "font-mono tabular-nums" : ""}`}>
        {value || "—"}
      </dd>
    </div>
  );
}

function EmptySectionCard({
  section,
  description,
  isPartial,
}: {
  section: string;
  description: string;
  isPartial: boolean;
}) {
  return (
    <div className="rounded-sm border border-status-warning/25 bg-status-warning-light p-5 text-sm">
      <p className="font-display font-semibold text-ink">
        {section} —{" "}
        {isPartial
          ? "Not included in the public directory summary"
          : "No rows reported in the MahaRERA snapshot"}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{description}</p>
    </div>
  );
}
