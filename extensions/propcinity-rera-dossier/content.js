/* Propcinity RERA Dossier — content script.
 * Detects Maharashtra RERA numbers on property portals and renders a visual, chart-based
 * summarized Propcinity RERA Dossier inside an isolated Shadow DOM panel, with one-click
 * deep links to the full detailed dossier on the Propcinity website.
 */
(() => {
  "use strict";

  if (window.top !== window.self) return;
  const HOST_ID = "propelder-rera-widget-host";
  if (document.getElementById(HOST_ID)) return;

  const RERA_GLOBAL = /\bP(?:\d{11}|[RCMP]\d{13})\b/gi;
  const RERA_TEST = /\bP(?:\d{11}|[RCMP]\d{13})\b/i;
  const RERA_EXACT = /^P(?:\d{11}|[RCMP]\d{13})$/;
  const MAX_IDS = 8;
  const NUM_FMT = new Intl.NumberFormat("en-IN");
  const DATE_FMT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  const SHORT_DATE_FMT = new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit" });

  const state = {
    ids: [],
    activeId: null,
    activeTab: "overview", // overview | towers | financials | legal | activity
    status: "idle", // idle | loading | ready | error
    data: null,
    error: null,
    copied: false,
    collapsed: false,
    dismissed: false,
  };
  let autoShow = true;
  let themePref = "auto"; // auto | light | dark
  let host = null;
  let shadow = null;
  let rootEl = null;
  let requestSeq = 0;
  let scanTimer = null;
  let copyTimer = null;
  let lastUrl = location.href;
  const cache = new Map();

  const ASSET_LOGO_LIGHT_BG = chrome.runtime.getURL("assets/logo.png");
  const ASSET_LOGO_DARK_BG = chrome.runtime.getURL("assets/logo-light.png");
  const ASSET_MARK_LIGHT_BG = chrome.runtime.getURL("assets/favicon-mark.png");

  function resolveIsDark() {
    if (themePref === "dark") return true;
    if (themePref === "light") return false;
    try {
      return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    } catch {
      return false;
    }
  }

  function applyTheme() {
    if (!rootEl) return;
    rootEl.setAttribute("data-theme", resolveIsDark() ? "dark" : "light");
  }

  try {
    chrome.storage.sync.get({ autoShow: true, theme: "auto" }, (stored) => {
      autoShow = !(stored && stored.autoShow === false);
      themePref = stored && (stored.theme === "dark" || stored.theme === "light") ? stored.theme : "auto";
      applyTheme();
      if (state.ids.length > 0 && !state.dismissed) render();
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "sync") return;
      if (changes.autoShow) {
        autoShow = changes.autoShow.newValue !== false;
      }
      if (changes.theme) {
        const next = changes.theme.newValue;
        themePref = next === "dark" || next === "light" ? next : "auto";
        applyTheme();
        if (state.ids.length > 0 && !state.dismissed) render();
      }
    });
    if (window.matchMedia) {
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        if (themePref === "auto") {
          applyTheme();
          if (state.ids.length > 0 && !state.dismissed) render();
        }
      });
    }
  } catch {
    /* storage unavailable */
  }

  /* ------------------------------------------------------------ helpers */

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtNum(value) {
    const n = Number(value || 0);
    if (!Number.isFinite(n)) return "0";
    return NUM_FMT.format(n);
  }

  function fmtInr(amountInr) {
    const n = Number(amountInr || 0);
    if (!Number.isFinite(n) || n <= 0) return "—";
    const cr = n / 10_000_000;
    if (Math.abs(cr) >= 1) return `₹${cr.toFixed(cr >= 100 ? 0 : 1)} Cr`;
    const lakh = n / 100_000;
    return `₹${lakh.toFixed(0)} L`;
  }

  function fmtDate(iso) {
    if (!iso) return "Not reported";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return DATE_FMT.format(d);
  }

  function fmtShortDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return SHORT_DATE_FMT.format(d);
  }

  function relTime(iso) {
    if (!iso) return "unknown";
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return String(iso);
    const diff = Date.now() - t;
    if (diff < 60_000) return "just now";
    const mins = Math.round(diff / 60_000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.round(hrs / 24);
    if (days < 30) return `${days}d ago`;
    return fmtDate(iso);
  }

  function clampPct(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(100, n));
  }

  function websiteTabFor(extTab) {
    if (extTab === "towers") return "sales";
    if (extTab === "financials") return "financials";
    if (extTab === "legal") return "complaints";
    if (extTab === "activity") return "changelog";
    return "overview";
  }

  /* -------------------------------------------------------- SVG chart builders */

  function svgRing(pct, color, label, sub, known = true) {
    const r = 23;
    const c = 2 * Math.PI * r;
    const cleanPct = known ? clampPct(pct) : 0;
    const dashOffset = c * (1 - cleanPct / 100);
    const displayVal = known ? `${Math.round(cleanPct)}%` : "—";
    return `<div class="pc-gauge">
      <div class="pc-ring-wrap">
        <svg viewBox="0 0 58 58" class="pc-ring" aria-hidden="true">
          <circle cx="29" cy="29" r="${r}" fill="none" stroke="var(--surface-raised)" stroke-width="5.5" />
          ${
            known && cleanPct > 0
              ? `<circle cx="29" cy="29" r="${r}" fill="none" stroke="${esc(color)}" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}" transform="rotate(-90 29 29)" />`
              : ""
          }
        </svg>
        <span class="pc-ring-val">${esc(displayVal)}</span>
      </div>
      <div class="pc-gauge-label">${esc(label)}</div>
      <div class="pc-gauge-sub">${esc(sub)}</div>
    </div>`;
  }

  function renderTimelineTrack(project, possession) {
    const regTs = Date.parse(project.registrationDate || "");
    const origTs = Date.parse(project.originalCompletionDate || "");
    const revTs = Date.parse(project.revisedCompletionDate || "");
    const nowTs = Date.now();

    const hasRange = Number.isFinite(regTs) && Number.isFinite(revTs) && revTs > regTs;
    const elapsedPct = hasRange ? clampPct(((nowTs - regTs) / (revTs - regTs)) * 100) : 0;
    const origPct =
      hasRange && Number.isFinite(origTs) && origTs >= regTs && origTs <= revTs
        ? clampPct(((origTs - regTs) / (revTs - regTs)) * 100)
        : 100;

    const pillClass = !possession.known ? "neutral" : possession.extended ? "warn" : "";

    return `<div class="pc-timeline-card">
      <div class="pc-tl-head">
        <span class="pc-box-k">Possession Timeline</span>
        <span class="pc-badge ${pillClass}">${esc(possession.shortLabel)}</span>
      </div>
      <div class="pc-tl-track" aria-hidden="true">
        <div class="pc-tl-base"></div>
        ${
          possession.extended && hasRange && origPct < 99
            ? `<div class="pc-tl-ext" style="left:${origPct.toFixed(1)}%;width:${(100 - origPct).toFixed(1)}%"></div>`
            : ""
        }
        ${
          hasRange
            ? `<div class="pc-tl-elapsed" style="width:${elapsedPct.toFixed(1)}%"></div>`
            : ""
        }
        <span class="pc-tl-dot start" title="Registered"></span>
        ${
          possession.extended && hasRange && origPct < 96 && origPct > 8
            ? `<span class="pc-tl-dot orig" style="left:${origPct.toFixed(1)}%" title="Original target"></span>`
            : ""
        }
        <span class="pc-tl-dot end ${possession.extended ? "warn" : "good"}" title="Revised completion"></span>
      </div>
      <div class="pc-tl-dates">
        <span>Reg <strong>${esc(fmtShortDate(project.registrationDate))}</strong></span>
        ${
          possession.extended
            ? `<span class="pc-tl-orig">Orig <strong>${esc(fmtShortDate(project.originalCompletionDate))}</strong></span>`
            : ""
        }
        <span>Target <strong>${esc(fmtShortDate(project.revisedCompletionDate))}</strong></span>
      </div>
    </div>`;
  }

  /* -------------------------------------------------------- DOM scanning */

  function extractIdsFromText(text, seen, found) {
    if (!text || text.length < 12 || !RERA_TEST.test(text)) return;
    RERA_GLOBAL.lastIndex = 0;
    let match;
    while ((match = RERA_GLOBAL.exec(text)) !== null) {
      const id = match[0].toUpperCase();
      if (!RERA_EXACT.test(id) || seen.has(id)) continue;
      seen.add(id);
      found.push(id);
      if (found.length >= MAX_IDS) break;
    }
  }

  function scanNodeSubtree(root, seen, found) {
    if (!root || found.length >= MAX_IDS) return;
    if (host && (root === host || (root.nodeType === 1 && host.contains(root)))) return;

    if (root.nodeType === 3) {
      const parent = root.parentElement;
      if (parent) {
        const tag = parent.tagName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEXTAREA") return;
      }
      extractIdsFromText(root.nodeValue, seen, found);
      return;
    }

    const bulkText = root.textContent;
    if (!bulkText || bulkText.length < 12 || !RERA_TEST.test(bulkText)) return;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const text = node.nodeValue;
        if (!text || text.length < 12) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        const tag = parent.tagName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEXTAREA") {
          return NodeFilter.FILTER_REJECT;
        }
        if (host && host.contains(parent)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    let node;
    while ((node = walker.nextNode())) {
      extractIdsFromText(node.nodeValue, seen, found);
      if (found.length >= MAX_IDS) return;
    }
  }

  function collectReraIds(includeAttrFallback = true) {
    const found = [];
    const seen = new Set();

    extractIdsFromText(document.title, seen, found);
    if (found.length >= MAX_IDS) return found;

    const root = document.body || document.documentElement;
    if (!root) return found;

    scanNodeSubtree(root, seen, found);
    if (found.length > 0 || !includeAttrFallback) return found;

    const attrNodes = root.querySelectorAll(
      "a[href], area[href], meta[content], [data-rera], [data-rera-number], [title], [aria-label]"
    );
    const limit = Math.min(attrNodes.length, 2500);
    const attrs = ["href", "content", "data-rera", "data-rera-number", "title", "aria-label"];
    for (let i = 0; i < limit && found.length < MAX_IDS; i += 1) {
      const el = attrNodes[i];
      if (host && host.contains(el)) continue;
      for (let a = 0; a < attrs.length; a += 1) {
        const value = el.getAttribute(attrs[a]);
        if (!value || value.length < 12) continue;
        if (RERA_TEST.test(value)) {
          extractIdsFromText(value, seen, found);
        } else if (value.includes("%")) {
          try {
            extractIdsFromText(decodeURIComponent(value), seen, found);
          } catch {
            /* malformed URI encoding */
          }
        }
        if (found.length >= MAX_IDS) break;
      }
    }

    return found;
  }

  function applyDetectedIds(found) {
    if (found.length === 0) return;

    const changed =
      found.length !== state.ids.length || found.some((id, idx) => id !== state.ids[idx]);
    if (!changed) return;

    state.ids = found;
    if (!state.activeId || !found.includes(state.activeId)) {
      state.activeId = found[0];
      state.activeTab = "overview";
      state.dismissed = false;
      state.collapsed = !autoShow;
      if (autoShow) {
        void loadProject(state.activeId);
      } else {
        render();
      }
    } else {
      render();
    }
  }

  function refreshDetection(includeAttrFallback = true) {
    if (!document.body) return;
    let found;
    try {
      found = collectReraIds(includeAttrFallback);
    } catch {
      return;
    }
    applyDetectedIds(found);
  }

  let scanQueued = false;
  function scheduleScan(delay = 350, includeAttrFallback = false) {
    if (scanQueued) return;
    scanQueued = true;
    window.clearTimeout(scanTimer);
    scanTimer = window.setTimeout(() => {
      scanQueued = false;
      refreshDetection(includeAttrFallback);
    }, delay);
  }

  /* -------------------------------------------------------------- loading */

  async function loadProject(reraId, options = {}) {
    const id = String(reraId || "").toUpperCase();
    if (!RERA_EXACT.test(id)) return;

    state.activeId = id;
    const seq = ++requestSeq;

    const cached = cache.get(id);
    if (!options.refresh && !options.force && cached && Date.now() - cached.at < 60_000) {
      state.data = cached.data;
      state.status = "ready";
      state.error = null;
      render();
      return;
    }

    state.status = "loading";
    state.error = null;
    state.data = null;
    render();

    let response;
    try {
      response = await chrome.runtime.sendMessage({
        type: "propelder:lookup",
        reraId: id,
        refresh: Boolean(options.refresh),
        force: Boolean(options.force),
      });
    } catch {
      if (seq !== requestSeq) return;
      state.status = "error";
      state.error =
        "The Propcinity extension was reloaded or updated. Refresh this page and try again.";
      render();
      return;
    }

    if (seq !== requestSeq) return;
    if (!response || !response.ok) {
      state.status = "error";
      state.error = (response && response.message) || "Lookup failed.";
      state.data = null;
      render();
      return;
    }

    cache.set(id, { at: Date.now(), data: response.data });
    state.data = response.data;
    state.status = "ready";
    state.error = null;
    render();
  }

  /* -------------------------------------------------------------- metrics */

  function computePossession(project) {
    const original = project.originalCompletionDate;
    const revised = project.revisedCompletionDate;
    if (!original || !revised) {
      return { known: false, extended: false, shortLabel: "Not reported", months: 0 };
    }
    const start = Date.parse(original);
    const end = Date.parse(revised);
    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      return { known: false, extended: false, shortLabel: "Not reported", months: 0 };
    }
    const diffDays = Math.round((end - start) / 86_400_000);
    if (diffDays <= 0) {
      return { known: true, extended: false, shortLabel: "On Schedule", months: 0 };
    }
    const months = Math.max(1, Math.round(diffDays / 30.44));
    const delta = months >= 12 ? `+${(months / 12).toFixed(1).replace(/\.0$/, "")} yr` : `+${months} mo`;
    return { known: true, extended: true, shortLabel: `Extended (${delta})`, months };
  }

  function getComplaintStats(project) {
    if (project.complaintsSummary) {
      return {
        total: Number(project.complaintsSummary.total) || 0,
        escalated: Number(project.complaintsSummary.escalated) || 0,
        recent: Array.isArray(project.complaintsSummary.recent) ? project.complaintsSummary.recent : [],
      };
    }
    const list = Array.isArray(project.complaints) ? project.complaints : [];
    return {
      total: list.length,
      escalated: list.filter((c) => c.isEscalated).length,
      recent: list.slice(0, 4),
    };
  }

  function getLitigationStats(project) {
    if (project.litigationsSummary) {
      return {
        total: Number(project.litigationsSummary.total) || 0,
        injunctions: Number(project.litigationsSummary.injunctions) || 0,
        recent: Array.isArray(project.litigationsSummary.recent) ? project.litigationsSummary.recent : [],
      };
    }
    const list = Array.isArray(project.litigations) ? project.litigations : [];
    return {
      total: list.length,
      injunctions: list.filter((l) => l.injunctionPassed).length,
      recent: list.slice(0, 3),
    };
  }

  function computeAggregates(project) {
    const isPartial = project.fieldCompleteness === "partial";
    const totalUnits = Number(project.totalUnits || 0);
    const soldUnits = Number(project.soldUnits || 0);
    const salesList = Array.isArray(project.sales) ? project.sales : [];
    const bookedUnits = salesList.reduce((s, r) => s + Number(r.booked || 0), 0);
    const mortgagedUnits = salesList.reduce((s, r) => s + Number(r.mortgaged || 0), 0);
    const unsoldUnits = Math.max(0, totalUnits - soldUnits - bookedUnits - mortgagedUnits);
    const totalUnitsKnown = !(isPartial && totalUnits === 0) && totalUnits > 0;
    const soldPct = totalUnitsKnown ? Math.round((soldUnits / totalUnits) * 100) : 0;

    const progressList = Array.isArray(project.constructionProgress) ? project.constructionProgress : [];
    const hasProgress = progressList.length > 0;
    const avgProgress = hasProgress
      ? Math.round(
          progressList.reduce((s, b) => s + Number(b.overallMilestonePct || 0), 0) / progressList.length
        )
      : 0;

    const fin = project.financialsSummary || null;
    const hasCosts = Boolean(fin && Number(fin.estimatedCostInr || 0) > 0);
    const costPct = hasCosts ? Number(fin.costUtilPct || 0) : 0;

    const totalBuildings =
      Number(project.totalBuildings || 0) || progressList.length || salesList.length;

    return {
      isPartial,
      totalUnits,
      soldUnits,
      bookedUnits,
      mortgagedUnits,
      unsoldUnits,
      totalUnitsKnown,
      soldPct,
      progressList,
      hasProgress,
      avgProgress,
      salesList,
      fin,
      hasCosts,
      costPct,
      totalBuildings,
    };
  }

  /* ------------------------------------------------------------ styling (Propcinity) */

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .pc-root {
      --bg: #f7f5f0;
      --surface: #ffffff;
      --surface-raised: #efece4;
      --surface-dark: #161513;
      --border: rgba(22, 21, 19, 0.11);
      --border-strong: rgba(22, 21, 19, 0.22);
      --primary: #ff4500;
      --primary-strong: #c93600;
      --primary-hover: #a82c00;
      --primary-light: #fff0eb;
      --text: #161513;
      --text-sec: #4a4742;
      --text-muted: #5e5a53;
      --success: #15803d;
      --success-light: #ecfdf5;
      --warning: #b45309;
      --warning-light: #fef3c7;
      --danger: #b91c1c;
      --danger-light: #fef2f2;
      --unsold: #dfd9cd;
      --card-shadow: 0 18px 40px rgba(22, 21, 19, 0.2), 0 4px 12px rgba(22, 21, 19, 0.08);
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 2147483640;
      font-family: "Hanken Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-variant-numeric: tabular-nums;
      color: var(--text);
      line-height: 1.42;
      text-align: left;
      -webkit-font-smoothing: antialiased;
    }
    .pc-root[data-theme="dark"] {
      --bg: #121110;
      --surface: #1b1a18;
      --surface-raised: #262421;
      --surface-dark: #0b0a09;
      --border: rgba(245, 242, 236, 0.12);
      --border-strong: rgba(245, 242, 236, 0.24);
      --primary: #ff6a33;
      --primary-strong: #e04b14;
      --primary-hover: #c93d0b;
      --primary-light: rgba(255, 106, 51, 0.16);
      --text: #f5f2ec;
      --text-sec: #c5bfb4;
      --text-muted: #9e988c;
      --success: #4ade80;
      --success-light: rgba(74, 222, 128, 0.14);
      --warning: #fbbf24;
      --warning-light: rgba(251, 191, 36, 0.14);
      --danger: #f87171;
      --danger-light: rgba(248, 113, 113, 0.15);
      --unsold: #3a3630;
      --card-shadow: 0 18px 40px rgba(0, 0, 0, 0.55), 0 4px 12px rgba(0, 0, 0, 0.35);
    }
    .pc-card {
      width: 432px;
      max-width: calc(100vw - 24px);
      max-height: calc(100vh - 28px);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: var(--bg);
      border: 1px solid var(--border-strong);
      border-radius: 14px;
      box-shadow: var(--card-shadow);
    }
    .pc-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 11px 14px;
      border-bottom: 1px solid var(--border);
      background: var(--surface);
      flex: 0 0 auto;
    }
    .pc-brand { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .pc-logo-img {
      height: 15px;
      width: auto;
      display: block;
      object-fit: contain;
      user-select: none;
    }
    .pc-tag {
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--text-muted);
      border-radius: 5px;
      padding: 2px 6px;
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 9.5px;
      font-weight: 500;
    }
    .pc-actions { display: flex; align-items: center; gap: 4px; }
    .pc-icon-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 26px;
      height: 26px;
      padding: 0;
      border: 1px solid transparent;
      border-radius: 6px;
      background: transparent;
      color: var(--text-muted);
      font-size: 15px;
      line-height: 1;
      cursor: pointer;
    }
    .pc-icon-btn:hover { background: var(--bg); border-color: var(--border); color: var(--text); }
    .pc-icon-btn:disabled { opacity: 0.45; cursor: default; }
    .pc-icon-btn svg { width: 13px; height: 13px; }

    .pc-ids {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      padding: 8px 14px;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      flex: 0 0 auto;
    }
    .pc-chip {
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--text-sec);
      border-radius: 6px;
      padding: 2px 8px;
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10.5px;
      font-weight: 500;
      cursor: pointer;
    }
    .pc-chip:hover { border-color: var(--border-strong); color: var(--text); }
    .pc-chip.active { background: var(--surface-dark); border-color: var(--surface-dark); color: #ffffff; font-weight: 600; }

    .pc-scroll {
      overflow-y: auto;
      flex: 1 1 auto;
      padding: 12px 14px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .pc-scroll > * { flex-shrink: 0; }
    .pc-scroll::-webkit-scrollbar { width: 6px; }
    .pc-scroll::-webkit-scrollbar-thumb { background: rgba(22, 21, 19, 0.18); border-radius: 999px; }

    /* Hero Header Card */
    .pc-hero {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 11px 12px;
    }
    .pc-id-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 6px 8px;
    }
    .pc-id-left { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .pc-id-label { font-size: 10px; color: var(--text-muted); font-weight: 500; }
    .pc-mono {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px;
      font-weight: 600;
      color: var(--text);
    }
    .pc-copy-btn {
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text-sec);
      border-radius: 5px;
      padding: 1px 6px;
      font-size: 9.5px;
      font-weight: 600;
      cursor: pointer;
      font-family: inherit;
    }
    .pc-copy-btn:hover { border-color: var(--border-strong); color: var(--text); }
    .pc-badge {
      border-radius: 5px;
      border: 1px solid rgba(21, 128, 61, 0.28);
      padding: 1px 6px;
      font-size: 10px;
      font-weight: 600;
      background: var(--success-light);
      color: var(--success);
    }
    .pc-badge.warn { background: var(--warning-light); color: var(--warning); border-color: rgba(180, 83, 9, 0.28); }
    .pc-badge.danger { background: var(--danger-light); color: var(--danger); border-color: rgba(185, 28, 28, 0.28); }
    .pc-badge.neutral { background: var(--bg); color: var(--text-muted); border-color: var(--border); }
    .pc-badge.propcinity { background: var(--primary-light); color: var(--primary-strong); border-color: rgba(201, 54, 0, 0.28); }

    .pc-name {
      margin-top: 9px;
      font-family: "Bricolage Grotesque", "Hanken Grotesk", -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: 17px;
      font-weight: 700;
      letter-spacing: -0.025em;
      line-height: 1.2;
      color: var(--text);
    }
    .pc-loc { margin-top: 2px; font-size: 11px; color: var(--text-muted); }

    /* 3 Circular SVG Gauges */
    .pc-gauges {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 7px;
    }
    .pc-gauge {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 9px 7px 8px;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }
    .pc-ring-wrap { position: relative; width: 54px; height: 54px; }
    .pc-ring { width: 54px; height: 54px; display: block; }
    .pc-ring-val {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
      font-weight: 700;
      color: var(--text);
    }
    .pc-gauge-label { margin-top: 5px; font-size: 10.5px; font-weight: 700; color: var(--text); }
    .pc-gauge-sub {
      margin-top: 1px;
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 9.5px;
      color: var(--text-muted);
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* Visual Possession Timeline Card */
    .pc-timeline-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 9px 11px;
    }
    .pc-tl-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .pc-box-k {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 9.5px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted);
    }
    .pc-tl-track {
      position: relative;
      height: 14px;
      margin: 8px 3px 5px;
      display: flex;
      align-items: center;
    }
    .pc-tl-base {
      position: absolute;
      left: 0;
      right: 0;
      height: 5px;
      border-radius: 999px;
      background: var(--surface-raised);
    }
    .pc-tl-elapsed {
      position: absolute;
      left: 0;
      height: 5px;
      border-radius: 999px;
      background: var(--surface-dark);
    }
    .pc-tl-ext {
      position: absolute;
      height: 5px;
      border-radius: 999px;
      background: rgba(180, 83, 9, 0.35);
    }
    .pc-tl-dot {
      position: absolute;
      width: 9px;
      height: 9px;
      border-radius: 999px;
      border: 2px solid var(--surface);
      background: var(--surface-dark);
      transform: translateX(-50%);
    }
    .pc-tl-dot.start { left: 0%; }
    .pc-tl-dot.orig { background: var(--warning); }
    .pc-tl-dot.end { left: 100%; }
    .pc-tl-dot.end.good { background: var(--success); }
    .pc-tl-dot.end.warn { background: var(--primary-strong); }
    .pc-tl-dates {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 9.5px;
      color: var(--text-muted);
    }
    .pc-tl-dates strong { color: var(--text); font-weight: 600; }
    .pc-tl-orig strong { color: var(--warning); }

    /* Compact Compliance Strip */
    .pc-health-strip {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 7px;
    }
    .pc-stat-tile {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 9px;
      padding: 7px 9px;
    }
    .pc-stat-k { font-size: 9.5px; color: var(--text-muted); }
    .pc-stat-v {
      margin-top: 2px;
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 13px;
      font-weight: 700;
      color: var(--text);
    }
    .pc-stat-v.good { color: var(--success); }
    .pc-stat-v.warn { color: var(--warning); }
    .pc-stat-v.danger { color: var(--danger); }
    .pc-stat-sub { font-size: 9.5px; color: var(--text-muted); }

    /* Propcinity Dark-Active Section Tabs */
    .pc-tabs {
      display: flex;
      gap: 5px;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .pc-tabs::-webkit-scrollbar { display: none; }
    .pc-tab {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text-sec);
      border-radius: 6px;
      padding: 5px 9px;
      font-size: 11px;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      white-space: nowrap;
    }
    .pc-tab:hover { border-color: var(--border-strong); color: var(--text); }
    .pc-tab.active {
      background: var(--surface-dark);
      border-color: var(--surface-dark);
      color: #ffffff;
    }
    .pc-tab-count {
      border-radius: 4px;
      padding: 0 4px;
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 9.5px;
      background: var(--bg);
      color: var(--text-muted);
    }
    .pc-tab.active .pc-tab-count { background: rgba(255, 255, 255, 0.16); color: #ffffff; }

    /* Chart Panels */
    .pc-panel { display: flex; flex-direction: column; gap: 8px; }
    .pc-box {
      border: 1px solid var(--border);
      border-radius: 10px;
      background: var(--surface);
      padding: 10px 11px;
    }
    .pc-box-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 8px;
    }

    /* Stacked Segment Bar */
    .pc-stack {
      height: 10px;
      width: 100%;
      border-radius: 999px;
      background: var(--surface-raised);
      overflow: hidden;
      display: flex;
    }
    .pc-seg { height: 100%; }
    .pc-seg.sold { background: var(--success); }
    .pc-seg.booked { background: var(--primary-strong); }
    .pc-seg.mortgaged { background: var(--warning); }
    .pc-seg.unsold { background: var(--unsold); }
    .pc-legend {
      margin-top: 7px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px 12px;
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10px;
      color: var(--text-sec);
    }
    .pc-leg-item { display: inline-flex; align-items: center; gap: 5px; }
    .pc-swatch { width: 7px; height: 7px; border-radius: 2px; display: inline-block; }

    /* Paired / Horizontal Bar Charts */
    .pc-bars { display: flex; flex-direction: column; gap: 7px; }
    .pc-bar-row { display: flex; flex-direction: column; gap: 3px; }
    .pc-bar-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
    }
    .pc-bar-name { font-weight: 600; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pc-bar-val {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10.5px;
      font-weight: 700;
      color: var(--primary-strong);
      flex: 0 0 auto;
    }
    .pc-bar-val.good { color: var(--success); }
    .pc-bar-val.ink { color: var(--text); }
    .pc-bar-track {
      height: 6px;
      width: 100%;
      border-radius: 999px;
      background: var(--surface-raised);
      overflow: hidden;
    }
    .pc-bar-fill { height: 100%; border-radius: 999px; background: var(--primary-strong); }
    .pc-bar-fill.good { background: var(--success); }
    .pc-bar-fill.ink { background: var(--text); }
    .pc-bar-fill.warn { background: var(--warning); }

    /* Dual-Bar Tower Row */
    .pc-tower {
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--bg);
      padding: 7px 9px;
    }
    .pc-tower-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 5px; }
    .pc-tower-name { font-size: 11.5px; font-weight: 700; color: var(--text); }
    .pc-tower-units {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10px;
      color: var(--text-muted);
    }
    .pc-mini-bar-row {
      display: grid;
      grid-template-columns: 44px 1fr 34px;
      align-items: center;
      gap: 7px;
      margin-top: 3px;
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 9.5px;
      color: var(--text-muted);
    }
    .pc-mini-bar-row strong { text-align: right; color: var(--text); }

    .pc-kv-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
    .pc-kv { background: var(--bg); border: 1px solid var(--border); border-radius: 7px; padding: 6px 8px; }
    .pc-kv-k { font-size: 9.5px; color: var(--text-muted); }
    .pc-kv-v { font-size: 11.5px; font-weight: 600; color: var(--text); margin-top: 1px; overflow-wrap: anywhere; }
    .pc-kv-v.mono { font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }

    .pc-list { display: flex; flex-direction: column; gap: 6px; }
    .pc-item {
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--bg);
      padding: 7px 9px;
      font-size: 11px;
    }
    .pc-item-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
    .pc-item-sub { margin-top: 2px; font-size: 10.5px; color: var(--text-sec); }

    .pc-pill-row { display: flex; flex-wrap: wrap; gap: 5px; }
    .pc-mini-pill {
      border: 1px solid var(--border);
      background: var(--bg);
      border-radius: 5px;
      padding: 2px 7px;
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10px;
      color: var(--text-sec);
    }
    .pc-empty { font-size: 11px; color: var(--text-muted); }

    .pc-deep-link {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      border: none;
      background: transparent;
      padding: 2px 0;
      font-family: inherit;
      font-size: 11px;
      font-weight: 600;
      color: var(--primary-strong);
      cursor: pointer;
      text-decoration: underline;
      text-underline-offset: 3px;
      align-self: flex-start;
    }
    .pc-deep-link:hover { color: var(--primary-hover); }

    /* Sticky Footer */
    .pc-footer {
      flex: 0 0 auto;
      border-top: 1px solid var(--border);
      background: var(--surface);
      padding: 10px 14px;
    }
    .pc-actions-row { display: flex; gap: 7px; }
    .pc-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      border: 1px solid var(--border-strong);
      border-radius: 6px;
      background: var(--surface);
      color: var(--text);
      padding: 8px 11px;
      font-family: inherit;
      font-size: 11.5px;
      font-weight: 600;
      text-decoration: none;
      cursor: pointer;
      white-space: nowrap;
    }
    .pc-btn:hover { border-color: var(--text); }
    .pc-btn.primary {
      flex: 1 1 auto;
      background: var(--primary-strong);
      border-color: var(--primary-strong);
      color: #ffffff;
    }
    .pc-btn.primary:hover { background: var(--primary-hover); border-color: var(--primary-hover); color: #ffffff; }
    .pc-foot-meta {
      margin-top: 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 9.5px;
      color: var(--text-muted);
    }

    /* Loading Skeleton & Error */
    .pc-state { display: flex; align-items: flex-start; gap: 10px; font-size: 12px; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 12px; }
    .pc-state p { margin: 4px 0 0; color: var(--text-sec); font-size: 11.5px; }
    .pc-state strong { font-size: 13px; color: var(--text); }
    .pc-error strong { color: var(--danger); }
    .pc-spinner {
      flex: 0 0 16px;
      width: 16px;
      height: 16px;
      margin-top: 2px;
      border-radius: 999px;
      border: 2px solid var(--primary-light);
      border-top-color: var(--primary-strong);
      animation: pc-spin 0.8s linear infinite;
    }
    @keyframes pc-spin { to { transform: rotate(360deg); } }
    @keyframes pc-shimmer {
      0% { background-position: -200% 0; }
      100% { background-position: 200% 0; }
    }
    .pc-skel {
      border-radius: 6px;
      background: linear-gradient(90deg, var(--surface-raised) 0%, var(--border-strong) 50%, var(--surface-raised) 100%);
      background-size: 200% 100%;
      animation: pc-shimmer 1.4s ease-in-out infinite;
    }
    .pc-skel-banner {
      display: flex;
      align-items: center;
      gap: 9px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 9px 11px;
      font-size: 11px;
      color: var(--text-sec);
    }
    .pc-skel-banner strong { color: var(--text); font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; }
    .pc-skel-ring { width: 54px; height: 54px; border-radius: 999px; }
    .pc-skel-line { height: 10px; }
    .pc-skel-line.lg { height: 16px; }
    .pc-skel-line.sm { height: 8px; }
    .pc-skel-pill { height: 22px; width: 62px; border-radius: 6px; }
    .pc-skel-stack { display: flex; flex-direction: column; gap: 7px; }
    @media (prefers-reduced-motion: reduce) {
      .pc-spinner, .pc-skel { animation: none; }
    }
    .pc-state-actions { display: flex; gap: 7px; margin-top: 10px; }

    /* Collapsed Pill */
    .pc-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      max-width: calc(100vw - 24px);
      border: 1px solid var(--border-strong);
      border-radius: 10px;
      background: var(--surface);
      color: var(--text);
      padding: 7px 12px 7px 8px;
      box-shadow: 0 10px 26px rgba(22, 21, 19, 0.2);
      cursor: pointer;
      font-family: inherit;
      font-size: 12px;
    }
    .pc-pill:hover { border-color: var(--primary-strong); }
    .pc-pill-mark {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 26px;
      height: 26px;
      flex: 0 0 26px;
      border-radius: 6px;
      background: #ffffff;
      border: 1px solid rgba(22, 21, 19, 0.14);
      padding: 3px;
    }
    .pc-pill-mark img { width: 100%; height: auto; display: block; object-fit: contain; }
    .pc-pill-text { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 240px; }
    .pc-pill-cta { color: var(--primary-strong); font-weight: 700; font-size: 11px; }
  `;

  const ICON_REFRESH =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/></svg>';
  const ICON_SUN =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';
  const ICON_MOON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';

  function ensureWidget() {
    if (host && host.isConnected) return;
    host = document.getElementById(HOST_ID) || document.createElement("div");
    host.id = HOST_ID;
    host.style.cssText =
      "position:fixed !important;right:0 !important;bottom:0 !important;width:0 !important;height:0 !important;z-index:2147483640 !important;";
    if (!host.isConnected) {
      (document.body || document.documentElement).appendChild(host);
    }
    shadow = shadow || host.attachShadow({ mode: "closed" });
    shadow.innerHTML = "";
    const style = document.createElement("style");
    style.textContent = CSS;
    shadow.appendChild(style);
    rootEl = document.createElement("div");
    rootEl.className = "pc-root";
    applyTheme();
    shadow.appendChild(rootEl);
    rootEl.addEventListener("click", handleClick);
  }

  /* -------------------------------------------------------- visual tab renderers */

  function renderTabOverview(project, agg) {
    const t = agg.totalUnits || 1;
    const soldW = agg.totalUnitsKnown ? (agg.soldUnits / t) * 100 : 0;
    const bookedW = agg.totalUnitsKnown ? (agg.bookedUnits / t) * 100 : 0;
    const mortW = agg.totalUnitsKnown ? (agg.mortgagedUnits / t) * 100 : 0;
    const unsoldW = agg.totalUnitsKnown ? Math.max(0, 100 - soldW - bookedW - mortW) : 0;

    const land = project.land || {};
    const landArea = Number(land.landAreaSqm || 0) > 0 ? `${fmtNum(land.landAreaSqm)} sq.m` : "—";
    const fsiArea = Number(land.totalPermissibleFsiSqm || 0) > 0 ? `${fmtNum(land.totalPermissibleFsiSqm)} sq.m` : "—";

    return `
      <div class="pc-box">
        <div class="pc-box-head">
          <span class="pc-box-k">Inventory Mix</span>
          <span class="pc-mono">${agg.totalUnitsKnown ? `${fmtNum(agg.totalUnits)} units` : "Not reported"}</span>
        </div>
        ${
          agg.totalUnitsKnown
            ? `<div class="pc-stack" aria-label="Unit sales breakdown">
                <div class="pc-seg sold" style="width:${soldW.toFixed(1)}%"></div>
                ${bookedW > 0 ? `<div class="pc-seg booked" style="width:${bookedW.toFixed(1)}%"></div>` : ""}
                ${mortW > 0 ? `<div class="pc-seg mortgaged" style="width:${mortW.toFixed(1)}%"></div>` : ""}
                <div class="pc-seg unsold" style="width:${unsoldW.toFixed(1)}%"></div>
              </div>
              <div class="pc-legend">
                <span class="pc-leg-item"><span class="pc-swatch" style="background:var(--success)"></span>Sold ${fmtNum(agg.soldUnits)}</span>
                <span class="pc-leg-item"><span class="pc-swatch" style="background:var(--unsold)"></span>Unsold ${fmtNum(agg.unsoldUnits)}</span>
                ${agg.bookedUnits > 0 ? `<span class="pc-leg-item"><span class="pc-swatch" style="background:var(--primary-strong)"></span>Booked ${fmtNum(agg.bookedUnits)}</span>` : ""}
                ${agg.mortgagedUnits > 0 ? `<span class="pc-leg-item"><span class="pc-swatch" style="background:var(--warning)"></span>Mortgaged ${fmtNum(agg.mortgagedUnits)}</span>` : ""}
              </div>`
            : `<div class="pc-empty">Unit breakdown not reported in public summary.</div>`
        }
      </div>

      <div class="pc-box">
        <div class="pc-box-head">
          <span class="pc-box-k">Cost Spent vs. Physical Progress</span>
          <span class="pc-mono">${agg.hasCosts || agg.hasProgress ? "Sanity check" : "—"}</span>
        </div>
        <div class="pc-bars">
          <div class="pc-bar-row">
            <div class="pc-bar-top">
              <span class="pc-bar-name">Cost Incurred (Form 2/3)</span>
              <span class="pc-bar-val">${agg.hasCosts ? `${agg.costPct}%` : "Not reported"}</span>
            </div>
            <div class="pc-bar-track"><div class="pc-bar-fill" style="width:${agg.hasCosts ? clampPct(agg.costPct) : 0}%"></div></div>
          </div>
          <div class="pc-bar-row">
            <div class="pc-bar-top">
              <span class="pc-bar-name">Construction Milestones (Form 1)</span>
              <span class="pc-bar-val ${agg.avgProgress >= 75 ? "good" : "ink"}">${agg.hasProgress ? `${agg.avgProgress}%` : "Not reported"}</span>
            </div>
            <div class="pc-bar-track"><div class="pc-bar-fill ${agg.avgProgress >= 75 ? "good" : "ink"}" style="width:${agg.hasProgress ? clampPct(agg.avgProgress) : 0}%"></div></div>
          </div>
        </div>
      </div>

      <div class="pc-box">
        <div class="pc-box-head"><span class="pc-box-k">Land &amp; Filing Identity</span></div>
        <div class="pc-kv-grid">
          <div class="pc-kv"><div class="pc-kv-k">Planning Authority</div><div class="pc-kv-v">${esc(land.ulbType && land.ulbType !== "—" ? land.ulbType : "—")}</div></div>
          <div class="pc-kv"><div class="pc-kv-k">Land / FSI</div><div class="pc-kv-v mono">${esc(landArea)} · ${esc(fsiArea)}</div></div>
        </div>
      </div>

      <button type="button" class="pc-deep-link" data-action="open-tab" data-tab="overview">
        Open full land boundaries, address &amp; geo-tag on website →
      </button>
    `;
  }

  function renderTabTowers(project, agg) {
    const salesByName = new Map();
    for (const s of agg.salesList) {
      salesByName.set(String(s.buildingName || "").toLowerCase(), s);
    }
    const merged = [];
    const seen = new Set();
    for (const b of agg.progressList) {
      const k = String(b.buildingName || "").toLowerCase();
      seen.add(k);
      merged.push({
        name: b.buildingName,
        buildPct: clampPct(b.overallMilestonePct),
        hasBuild: true,
        sales: salesByName.get(k) || null,
      });
    }
    for (const s of agg.salesList) {
      const k = String(s.buildingName || "").toLowerCase();
      if (seen.has(k)) continue;
      merged.push({ name: s.buildingName, buildPct: 0, hasBuild: false, sales: s });
    }

    const shown = merged.slice(0, 5);
    const more = Math.max(0, merged.length - shown.length);
    const parking = Number(project.parkingTotal || 0);

    return `
      <div class="pc-box">
        <div class="pc-box-head">
          <span class="pc-box-k">Tower-Wise Sales &amp; Build Chart</span>
          <span class="pc-mono">${merged.length} tower${merged.length === 1 ? "" : "s"}</span>
        </div>
        ${
          shown.length === 0
            ? `<div class="pc-empty">Tower breakdown not reported in public summary.</div>`
            : `<div class="pc-bars">${shown
                .map((row) => {
                  const s = row.sales;
                  const soldPct = s && s.total > 0 ? Math.round((s.sold / s.total) * 100) : null;
                  return `<div class="pc-tower">
                    <div class="pc-tower-head">
                      <span class="pc-tower-name">${esc(row.name)}</span>
                      <span class="pc-tower-units">${s ? `${fmtNum(s.sold)}/${fmtNum(s.total)} sold` : "Form 1"}</span>
                    </div>
                    ${
                      soldPct !== null
                        ? `<div class="pc-mini-bar-row">
                            <span>Sales</span>
                            <div class="pc-bar-track"><div class="pc-bar-fill good" style="width:${soldPct}%"></div></div>
                            <strong>${soldPct}%</strong>
                          </div>`
                        : ""
                    }
                    ${
                      row.hasBuild
                        ? `<div class="pc-mini-bar-row">
                            <span>Build</span>
                            <div class="pc-bar-track"><div class="pc-bar-fill" style="width:${row.buildPct}%"></div></div>
                            <strong>${Math.round(row.buildPct)}%</strong>
                          </div>`
                        : ""
                    }
                  </div>`;
                })
                .join("")}</div>`
        }
        ${
          more > 0 || parking > 0
            ? `<div class="pc-pill-row" style="margin-top:8px">
                ${more > 0 ? `<span class="pc-mini-pill">+${more} more tower${more === 1 ? "" : "s"} on website</span>` : ""}
                ${parking > 0 ? `<span class="pc-mini-pill">Parking: ${fmtNum(parking)} slots</span>` : ""}
              </div>`
            : ""
        }
      </div>
      <button type="button" class="pc-deep-link" data-action="open-tab" data-tab="sales">
        See all towers, floor-wise inventory &amp; activity checklist →
      </button>
    `;
  }

  function renderTabFinancials(project, agg) {
    const fin = agg.fin;
    const bank = fin && fin.designatedBank ? fin.designatedBank : {};
    const bankDisplay =
      bank.bankName && bank.bankName !== "—"
        ? `${bank.bankName}${bank.branchName && bank.branchName !== "—" ? ` — ${bank.branchName}` : ""}`
        : "Not reported";
    const encs = fin && Array.isArray(fin.encumbrances) ? fin.encumbrances : [];
    const encCount = fin ? Number(fin.encumbranceCount || 0) : 0;

    return `
      <div class="pc-box">
        <div class="pc-box-head">
          <span class="pc-box-k">Project Cost Utilization</span>
          <span class="pc-bar-val">${agg.hasCosts ? `${agg.costPct}% spent` : "—"}</span>
        </div>
        ${
          agg.hasCosts
            ? `<div class="pc-stack">
                <div class="pc-seg booked" style="width:${clampPct(agg.costPct).toFixed(1)}%"></div>
                <div class="pc-seg unsold" style="width:${Math.max(0, 100 - clampPct(agg.costPct)).toFixed(1)}%"></div>
              </div>
              <div class="pc-kv-grid" style="margin-top:8px">
                <div class="pc-kv"><div class="pc-kv-k">Incurred</div><div class="pc-kv-v mono">${esc(fmtInr(fin.costIncurredInr))}</div></div>
                <div class="pc-kv"><div class="pc-kv-k">Estimated Total</div><div class="pc-kv-v mono">${esc(fmtInr(fin.estimatedCostInr))}</div></div>
              </div>`
            : `<div class="pc-empty">Cost estimates not reported in public summary.</div>`
        }
      </div>

      <div class="pc-box">
        <div class="pc-box-head">
          <span class="pc-box-k">70% Escrow Bank &amp; Charges</span>
          <span class="pc-badge ${encCount > 0 ? "warn" : ""}">${encCount > 0 ? `${encCount} CERSAI / Charge` : "No charges"}</span>
        </div>
        <div style="font-size:11.5px;font-weight:600;color:var(--text)">${esc(bankDisplay)}</div>
        ${
          encs.length > 0
            ? `<div class="pc-pill-row" style="margin-top:7px">${encs
                .map((e) => `<span class="pc-mini-pill">${esc(e.lenderName)}</span>`)
                .join("")}</div>`
            : ""
        }
      </div>

      <button type="button" class="pc-deep-link" data-action="open-tab" data-tab="financials">
        View building-wise Form 2/3 cost table on website →
      </button>
    `;
  }

  function renderTabLegal(project, complaintStats, litigationStats) {
    const docCats = project.documentCategories || {};
    const catEntries = Object.entries(docCats)
      .filter(([, count]) => Number(count) > 0)
      .sort((a, b) => Number(b[1]) - Number(a[1]));
    const maxCat = catEntries.length > 0 ? Math.max(...catEntries.map(([, c]) => Number(c))) : 1;
    const recentComplaints = Array.isArray(complaintStats.recent) ? complaintStats.recent.slice(0, 3) : [];
    const recentCases = Array.isArray(litigationStats.recent) ? litigationStats.recent.slice(0, 2) : [];

    return `
      <div class="pc-box">
        <div class="pc-box-head">
          <span class="pc-box-k">Statutory Documents Breakdown</span>
          <span class="pc-mono">${Number(project.documentsCount || 0)} files</span>
        </div>
        ${
          catEntries.length === 0
            ? `<div class="pc-empty">No statutory document breakdown in summary.</div>`
            : `<div class="pc-bars">${catEntries
                .map(([cat, count]) => {
                  const pct = Math.round((Number(count) / maxCat) * 100);
                  return `<div class="pc-bar-row">
                    <div class="pc-bar-top">
                      <span class="pc-bar-name">${esc(cat)}</span>
                      <span class="pc-bar-val ink">${count}</span>
                    </div>
                    <div class="pc-bar-track"><div class="pc-bar-fill ink" style="width:${pct}%"></div></div>
                  </div>`;
                })
                .join("")}</div>`
        }
      </div>

      <div class="pc-box">
        <div class="pc-box-head">
          <span class="pc-box-k">Complaints &amp; Disclosed Cases</span>
          <span class="pc-badge ${
            complaintStats.escalated > 0 || litigationStats.injunctions > 0
              ? "danger"
              : complaintStats.total > 0 || litigationStats.total > 0
                ? "warn"
                : ""
          }">${complaintStats.total} complaints · ${litigationStats.total} cases</span>
        </div>
        ${
          recentComplaints.length === 0 && recentCases.length === 0
            ? `<div class="pc-empty">No MahaRERA complaints or court litigations declared.</div>`
            : `<div class="pc-list">
                ${recentComplaints
                  .map(
                    (c) => `<div class="pc-item">
                      <div class="pc-item-head">
                        <span class="pc-mono">${esc(c.complaintNo || "Complaint")}</span>
                        <span class="pc-badge ${c.isEscalated ? "danger" : "warn"}">${esc(c.status || "Filed")}</span>
                      </div>
                    </div>`
                  )
                  .join("")}
                ${recentCases
                  .map(
                    (l) => `<div class="pc-item">
                      <div class="pc-item-head">
                        <strong>${esc(l.courtName || "Court")}</strong>
                        <span class="pc-badge ${l.injunctionPassed ? "danger" : "neutral"}">${l.injunctionPassed ? "Injunction" : esc(l.caseNumber || "Case")}</span>
                      </div>
                    </div>`
                  )
                  .join("")}
              </div>`
        }
      </div>

      <button type="button" class="pc-deep-link" data-action="open-tab" data-tab="${
        complaintStats.total > 0 ? "complaints" : "legal"
      }">
        Inspect all documents, UDINs &amp; full complaint table →
      </button>
    `;
  }

  function renderTabActivity(project) {
    const events = Array.isArray(project.recentChangelog) ? project.recentChangelog.slice(0, 3) : [];
    const byCat = project.changelogByCategory || {};
    const catEntries = Object.entries(byCat)
      .filter(([, count]) => Number(count) > 0)
      .sort((a, b) => Number(b[1]) - Number(a[1]));
    const maxCat = catEntries.length > 0 ? Math.max(...catEntries.map(([, c]) => Number(c))) : 1;

    const prof = project.professionalsSummary || { total: 0, byRole: {}, sroCount: 0 };
    const roleEntries = Object.entries(prof.byRole || {}).filter(([, c]) => Number(c) > 0);

    return `
      ${
        catEntries.length > 0
          ? `<div class="pc-box">
              <div class="pc-box-head">
                <span class="pc-box-k">Filing Activity by Category</span>
                <span class="pc-mono">${Number(project.changelogCount || 0)} events</span>
              </div>
              <div class="pc-bars">${catEntries
                .map(([cat, count]) => {
                  const pct = Math.round((Number(count) / maxCat) * 100);
                  const fillClass =
                    cat === "LEGAL" ? "warn" : cat === "TIMELINE" || cat === "STATUS" ? "" : "ink";
                  return `<div class="pc-bar-row">
                    <div class="pc-bar-top">
                      <span class="pc-bar-name">${esc(cat)}</span>
                      <span class="pc-bar-val ink">${Number(count) || 0}</span>
                    </div>
                    <div class="pc-bar-track"><div class="pc-bar-fill ${fillClass}" style="width:${pct}%"></div></div>
                  </div>`;
                })
                .join("")}</div>
            </div>`
          : ""
      }

      <div class="pc-box">
        <div class="pc-box-head">
          <span class="pc-box-k">Latest Changes</span>
          <span class="pc-mono">${events.length ? `Top ${events.length}` : "None yet"}</span>
        </div>
        ${
          events.length === 0
            ? `<div class="pc-empty">No snapshot changelog diffs recorded yet.</div>`
            : `<div class="pc-list">${events
                .map((ev) => {
                  const tone =
                    ev.severity === "critical" || ev.category === "LEGAL"
                      ? "danger"
                      : ev.severity === "warning" || ev.category === "TIMELINE" || ev.category === "STATUS"
                        ? "warn"
                        : "neutral";
                  return `<div class="pc-item">
                    <div class="pc-item-head">
                      <span class="pc-badge ${tone}">${esc(ev.category || "UPDATE")}</span>
                      <span class="pc-mono" style="font-size:9.5px;color:var(--text-muted)">${esc(fmtShortDate(ev.date))}</span>
                    </div>
                    <div class="pc-item-sub" style="color:var(--text);font-weight:600">${esc(ev.summary)}</div>
                  </div>`;
                })
                .join("")}</div>`
        }
      </div>

      ${
        roleEntries.length > 0
          ? `<div class="pc-box">
              <div class="pc-box-head">
                <span class="pc-box-k">Registered Team &amp; SRO</span>
                <span class="pc-mono">${Number(prof.total) || 0} listed</span>
              </div>
              <div class="pc-pill-row">${roleEntries
                .map(([role, count]) => `<span class="pc-mini-pill">${esc(role)}: ${Number(count) || 0}</span>`)
                .join("")}</div>
            </div>`
          : ""
      }

      <button type="button" class="pc-deep-link" data-action="open-tab" data-tab="changelog">
        View complete changelog &amp; professionals on website →
      </button>
    `;
  }

  /* ------------------------------------------------------------ main render */

  function render() {
    if (!state.ids.length || state.dismissed) {
      if (rootEl) rootEl.innerHTML = "";
      return;
    }
    ensureWidget();
    if (!rootEl) return;

    if (state.collapsed) {
      const project = state.data && state.data.project;
      const label =
        state.status === "ready" && project
          ? `${project.name} · ${state.activeId}`
          : state.status === "loading"
            ? `${state.activeId} · Loading…`
            : `${state.activeId} · RERA Dossier`;
      rootEl.innerHTML = `<button class="pc-pill" data-action="expand" title="Open Propcinity RERA Dossier">
        <span class="pc-pill-mark"><img src="${esc(ASSET_MARK_LIGHT_BG)}" alt="PC" /></span>
        <span class="pc-pill-text">${esc(label)}</span>
        <span class="pc-pill-cta">Dossier</span>
      </button>`;
      return;
    }

    const project = state.data && state.data.project;
    const idsHtml =
      state.ids.length > 1
        ? `<div class="pc-ids">${state.ids
            .map(
              (id) =>
                `<button class="pc-chip ${id === state.activeId ? "active" : ""}" data-action="switch" data-id="${esc(id)}">${esc(id)}</button>`
            )
            .join("")}</div>`
        : "";

    let bodyHtml;
    let footerHtml = "";

    if (state.status === "loading") {
      bodyHtml = `
        <div class="pc-skel-banner" role="status" aria-live="polite">
          <div class="pc-spinner" style="margin-top:0"></div>
          <div>
            Fetching live MahaRERA dossier for <strong>${esc(state.activeId)}</strong>…
          </div>
        </div>

        <div class="pc-hero pc-skel-stack" aria-hidden="true">
          <div class="pc-id-strip">
            <div class="pc-skel pc-skel-line" style="width:52%"></div>
            <div class="pc-skel pc-skel-line" style="width:20%"></div>
          </div>
          <div class="pc-skel pc-skel-line lg" style="width:74%;margin-top:2px"></div>
          <div class="pc-skel pc-skel-line sm" style="width:56%"></div>
        </div>

        <div class="pc-gauges" aria-hidden="true">
          ${[0, 1, 2]
            .map(
              () => `<div class="pc-gauge">
                <div class="pc-skel pc-skel-ring"></div>
                <div class="pc-skel pc-skel-line sm" style="width:68%;margin-top:7px"></div>
                <div class="pc-skel pc-skel-line sm" style="width:46%;margin-top:4px"></div>
              </div>`
            )
            .join("")}
        </div>

        <div class="pc-timeline-card pc-skel-stack" aria-hidden="true">
          <div class="pc-tl-head">
            <div class="pc-skel pc-skel-line sm" style="width:36%"></div>
            <div class="pc-skel pc-skel-line sm" style="width:24%"></div>
          </div>
          <div class="pc-skel" style="height:8px;width:100%;border-radius:999px;margin:4px 0"></div>
          <div class="pc-tl-dates">
            <div class="pc-skel pc-skel-line sm" style="width:26%"></div>
            <div class="pc-skel pc-skel-line sm" style="width:28%"></div>
          </div>
        </div>

        <div class="pc-health-strip" aria-hidden="true">
          ${[0, 1, 2]
            .map(
              () => `<div class="pc-stat-tile pc-skel-stack">
                <div class="pc-skel pc-skel-line sm" style="width:64%"></div>
                <div class="pc-skel pc-skel-line lg" style="width:34%"></div>
                <div class="pc-skel pc-skel-line sm" style="width:52%"></div>
              </div>`
            )
            .join("")}
        </div>

        <div class="pc-tabs" aria-hidden="true">
          ${[72, 62, 74, 58, 66]
            .map((w) => `<div class="pc-skel pc-skel-pill" style="width:${w}px"></div>`)
            .join("")}
        </div>

        <div class="pc-box pc-skel-stack" aria-hidden="true">
          <div class="pc-skel pc-skel-line sm" style="width:34%"></div>
          <div class="pc-skel" style="height:10px;width:100%;border-radius:999px"></div>
          <div class="pc-kv-grid">
            <div class="pc-skel" style="height:38px"></div>
            <div class="pc-skel" style="height:38px"></div>
          </div>
        </div>
      `;
    } else if (state.status === "error") {
      bodyHtml = `<div class="pc-state pc-error">
        <div>
          <strong>Could not load the RERA dossier</strong>
          <p>${esc(state.error || "Lookup failed.")}</p>
          <div class="pc-state-actions">
            <button class="pc-btn primary" data-action="retry">Retry</button>
            <button class="pc-btn" data-action="open">Open Website</button>
          </div>
        </div>
      </div>`;
    } else if (state.status === "ready" && project) {
      const possession = computePossession(project);
      const complaintStats = getComplaintStats(project);
      const litigationStats = getLitigationStats(project);
      const agg = computeAggregates(project);
      const docsCount = Number(project.documentsCount || 0);
      const legalCount = complaintStats.total + litigationStats.total;
      const changelogCount = Number(
        project.changelogCount || (Array.isArray(project.recentChangelog) ? project.recentChangelog.length : 0)
      );

      const addressParts = [
        project.address && project.address.locality,
        project.address && project.address.taluka,
        project.address && project.address.district,
      ].filter((v, idx, arr) => v && v !== "—" && arr.indexOf(v) === idx);

      const statusClass =
        project.status === "Active"
          ? ""
          : project.status === "Revoked" || project.status === "Under Abeyance"
            ? "danger"
            : "warn";

      const tabs = [
        { id: "overview", label: "Overview" },
        { id: "towers", label: "Towers", count: agg.totalBuildings || undefined },
        { id: "financials", label: "Financials" },
        { id: "legal", label: "Legal", count: legalCount > 0 ? legalCount : docsCount || undefined },
        { id: "activity", label: "Activity", count: changelogCount || undefined },
      ];

      let tabBody = "";
      if (state.activeTab === "towers") {
        tabBody = renderTabTowers(project, agg);
      } else if (state.activeTab === "financials") {
        tabBody = renderTabFinancials(project, agg);
      } else if (state.activeTab === "legal") {
        tabBody = renderTabLegal(project, complaintStats, litigationStats);
      } else if (state.activeTab === "activity") {
        tabBody = renderTabActivity(project);
      } else {
        tabBody = renderTabOverview(project, agg);
      }

      const soldSub = agg.totalUnitsKnown
        ? `${fmtNum(agg.soldUnits)}/${fmtNum(agg.totalUnits)}`
        : "Not reported";
      const buildSub = agg.hasProgress
        ? `${agg.progressList.length} bldg${agg.progressList.length === 1 ? "" : "s"}`
        : "Not reported";
      const costSub = agg.hasCosts ? fmtInr(agg.fin.costIncurredInr) : "Not reported";

      bodyHtml = `
        <div class="pc-hero">
          <div class="pc-id-strip">
            <div class="pc-id-left">
              <span class="pc-id-label">RERA No.</span>
              <span class="pc-mono">${esc(project.reraId)}</span>
              <button type="button" class="pc-copy-btn" data-action="copy-id">${state.copied ? "Copied ✓" : "Copy"}</button>
              <span class="pc-badge ${statusClass}">${esc(project.status || "Unknown")}</span>
            </div>
            ${project.projectType ? `<span class="pc-tag">${esc(project.projectType)}</span>` : ""}
          </div>
          <div class="pc-name">${esc(project.name || "Project")}</div>
          <div class="pc-loc">${esc(project.builderBrand || project.promoterRawName || "Promoter not reported")}${
            addressParts.length > 0 ? ` · ${esc(addressParts.join(", "))}` : ""
          }</div>
        </div>

        <div class="pc-gauges">
          ${svgRing(agg.soldPct, "var(--success)", "Units Sold", soldSub, agg.totalUnitsKnown)}
          ${svgRing(agg.avgProgress, agg.avgProgress >= 75 ? "var(--success)" : "var(--primary-strong)", "Construction", buildSub, agg.hasProgress)}
          ${svgRing(agg.costPct, "var(--text)", "Cost Spent", costSub, agg.hasCosts)}
        </div>

        ${renderTimelineTrack(project, possession)}

        <div class="pc-health-strip">
          <div class="pc-stat-tile">
            <div class="pc-stat-k">Complaints</div>
            <div class="pc-stat-v ${
              complaintStats.escalated > 0 ? "danger" : complaintStats.total > 0 ? "warn" : "good"
            }">${complaintStats.total}</div>
            <div class="pc-stat-sub">${complaintStats.escalated > 0 ? `${complaintStats.escalated} escalated` : "MahaRERA"}</div>
          </div>
          <div class="pc-stat-tile">
            <div class="pc-stat-k">Litigations</div>
            <div class="pc-stat-v ${
              litigationStats.injunctions > 0 ? "danger" : litigationStats.total > 0 ? "warn" : "good"
            }">${litigationStats.total}</div>
            <div class="pc-stat-sub">${litigationStats.injunctions > 0 ? `${litigationStats.injunctions} injunction` : "Disclosed"}</div>
          </div>
          <div class="pc-stat-tile">
            <div class="pc-stat-k">Statutory Docs</div>
            <div class="pc-stat-v">${docsCount}</div>
            <div class="pc-stat-sub">Uploaded</div>
          </div>
        </div>

        <div class="pc-tabs" role="tablist">
          ${tabs
            .map(
              (t) => `<button type="button" role="tab" aria-selected="${state.activeTab === t.id}" class="pc-tab ${
                state.activeTab === t.id ? "active" : ""
              }" data-action="tab" data-tab="${esc(t.id)}">${esc(t.label)}${
                typeof t.count === "number" ? `<span class="pc-tab-count">${t.count}</span>` : ""
              }</button>`
            )
            .join("")}
        </div>

        <div class="pc-panel">${tabBody}</div>
      `;

      const hasPropcinityListing = Boolean(state.data.propcinityProject && state.data.propcinityProject.path);
      const sourceLabel = hasPropcinityListing
        ? "Listed on Propcinity.in"
        : state.data.source === "maharera_public_api"
          ? "Live MahaRERA API"
          : state.data.source === "sample"
            ? "Preview dossier"
            : "Synced snapshot";
      const primaryCtaLabel = hasPropcinityListing
        ? "View Project on Propcinity ↗"
        : "Open Full RERA Dossier ↗";

      const safeOfficialUrl = (() => {
        const fallback = "https://maharerait.maharashtra.gov.in/";
        const raw = project.officialMahaReraUrl;
        if (typeof raw !== "string" || !raw.trim()) return fallback;
        try {
          const u = new URL(raw);
          return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : fallback;
        } catch {
          return fallback;
        }
      })();

      footerHtml = `<div class="pc-footer">
        <div class="pc-actions-row">
          <button type="button" class="pc-btn primary" data-action="open">${primaryCtaLabel}</button>
          <a class="pc-btn" href="${esc(safeOfficialUrl)}" target="_blank" rel="noreferrer">MahaRERA ↗</a>
        </div>
        <div class="pc-foot-meta">
          <span>${esc(sourceLabel)}</span>
          <span>Updated ${esc(relTime(project.lastSyncedAt))}</span>
        </div>
      </div>`;
    } else {
      bodyHtml = `<div class="pc-state"><div><strong>${esc(state.activeId || "RERA")}</strong><p>Open the dossier to inspect MahaRERA records.</p></div></div>`;
    }

    const isDark = resolveIsDark();
    const logoUrl = isDark ? ASSET_LOGO_DARK_BG : ASSET_LOGO_LIGHT_BG;

    rootEl.innerHTML = `<div class="pc-card" role="dialog" aria-label="Propcinity RERA Dossier">
      <div class="pc-head">
        <div class="pc-brand">
          <img class="pc-logo-img" src="${esc(logoUrl)}" alt="Propcinity" />
          <span class="pc-tag">RERA Dossier</span>
        </div>
        <div class="pc-actions">
          <button class="pc-icon-btn" data-action="toggle-theme" title="${isDark ? "Switch to light theme" : "Switch to dark theme"}">${isDark ? ICON_SUN : ICON_MOON}</button>
          <button class="pc-icon-btn" data-action="refresh" title="Refresh from MahaRERA" ${
            state.status === "loading" ? "disabled" : ""
          }>${ICON_REFRESH}</button>
          <button class="pc-icon-btn" data-action="minimize" title="Minimize">&#8211;</button>
          <button class="pc-icon-btn" data-action="close" title="Close">&#215;</button>
        </div>
      </div>
      ${idsHtml}
      <div class="pc-scroll">${bodyHtml}</div>
      ${footerHtml}
    </div>`;
  }

  function openWebsiteDossier(tab) {
    try {
      const targetTab = tab || websiteTabFor(state.activeTab);
      const hasProjectResolution = Boolean(state.data && "propcinityProject" in state.data);
      const propcinityPath =
        hasProjectResolution && state.data.propcinityProject && state.data.propcinityProject.path
          ? state.data.propcinityProject.path
          : hasProjectResolution
            ? null
            : undefined;
      chrome.runtime.sendMessage({
        type: "propelder:open",
        reraId: state.activeId,
        tab: targetTab,
        ...(propcinityPath !== undefined ? { propcinityPath } : {}),
      });
    } catch {
      /* ignore */
    }
  }

  function handleClick(event) {
    if (!event.isTrusted) return;
    const target = event.target && event.target.closest ? event.target.closest("[data-action]") : null;
    if (!target) return;
    const action = target.getAttribute("data-action");
    if (action === "minimize") {
      state.collapsed = true;
      render();
    } else if (action === "expand") {
      state.collapsed = false;
      if (state.activeId && !state.data && state.status !== "loading") {
        void loadProject(state.activeId);
      } else {
        render();
      }
    } else if (action === "toggle-theme") {
      const next = resolveIsDark() ? "light" : "dark";
      themePref = next;
      applyTheme();
      try {
        chrome.storage.sync.set({ theme: next });
      } catch {
        /* ignore */
      }
      render();
    } else if (action === "close") {
      state.dismissed = true;
      render();
    } else if (action === "refresh") {
      if (state.activeId && state.status !== "loading") {
        void loadProject(state.activeId, { refresh: true, force: true });
      }
    } else if (action === "retry") {
      if (state.activeId) void loadProject(state.activeId, { force: true });
    } else if (action === "switch") {
      const nextId = target.getAttribute("data-id");
      if (nextId) {
        state.activeId = nextId;
        state.activeTab = "overview";
        state.dismissed = false;
        state.collapsed = false;
        void loadProject(nextId);
      }
    } else if (action === "tab") {
      const nextTab = target.getAttribute("data-tab");
      if (nextTab && nextTab !== state.activeTab) {
        state.activeTab = nextTab;
        render();
      }
    } else if (action === "copy-id") {
      if (state.activeId && navigator.clipboard) {
        navigator.clipboard.writeText(state.activeId).catch(() => {});
        state.copied = true;
        window.clearTimeout(copyTimer);
        copyTimer = window.setTimeout(() => {
          state.copied = false;
          render();
        }, 1600);
        render();
      }
    } else if (action === "open") {
      openWebsiteDossier();
    } else if (action === "open-tab") {
      openWebsiteDossier(target.getAttribute("data-tab") || "overview");
    }
  }

  /* ------------------------------------------------------------- lifecycle */

  try {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message !== "object") return false;
      if (message.type === "propelder:getDetected") {
        sendResponse({
          ok: true,
          ids: state.ids,
          activeId: state.activeId,
          status: state.status,
          name: state.data && state.data.project ? state.data.project.name : null,
        });
        return false;
      }
      if (message.type === "propelder:activate" && message.reraId) {
        const id = String(message.reraId).toUpperCase();
        if (RERA_EXACT.test(id)) {
          if (!state.ids.includes(id)) state.ids = [id, ...state.ids].slice(0, MAX_IDS);
          state.activeId = id;
          state.activeTab = "overview";
          state.dismissed = false;
          state.collapsed = false;
          void loadProject(id);
          sendResponse({ ok: true });
        } else {
          sendResponse({ ok: false, message: "Invalid RERA number." });
        }
        return false;
      }
      return false;
    });
  } catch {
    /* extension context unavailable */
  }

  function handleNavigation() {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    state.ids = [];
    state.activeId = null;
    state.activeTab = "overview";
    state.status = "idle";
    state.data = null;
    state.error = null;
    state.dismissed = false;
    state.collapsed = false;
    requestSeq += 1;
    render();
    scheduleScan(500, true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => refreshDetection(true), { once: true });
  } else {
    refreshDetection(true);
  }

  const pendingNodes = new Set();
  let mutationTimer = null;

  function flushPendingMutations() {
    mutationTimer = null;
    if (location.href !== lastUrl) {
      pendingNodes.clear();
      handleNavigation();
      return;
    }
    if (pendingNodes.size === 0 || state.ids.length >= MAX_IDS) {
      pendingNodes.clear();
      return;
    }
    const found = [...state.ids];
    const seen = new Set(found);
    for (const node of pendingNodes) {
      if (node.isConnected) {
        scanNodeSubtree(node, seen, found);
        if (found.length >= MAX_IDS) break;
      }
    }
    pendingNodes.clear();
    applyDetectedIds(found);
  }

  try {
    const observer = new MutationObserver((mutations) => {
      if (location.href !== lastUrl) {
        handleNavigation();
        return;
      }
      if (state.ids.length >= MAX_IDS) return;
      let queued = false;
      for (let i = 0; i < mutations.length; i += 1) {
        const mutation = mutations[i];
        const target = mutation.target;
        if (host && target && (target === host || host.contains(target))) continue;

        if (mutation.type === "characterData") {
          const text = target && target.nodeValue;
          if (text && text.length >= 12 && RERA_TEST.test(text)) {
            pendingNodes.add(target);
            queued = true;
          }
        } else if (mutation.addedNodes && mutation.addedNodes.length > 0) {
          for (let j = 0; j < mutation.addedNodes.length; j += 1) {
            const added = mutation.addedNodes[j];
            if (added.nodeType !== 1 && added.nodeType !== 3) continue;
            if (host && (added === host || host.contains(added))) continue;
            pendingNodes.add(added);
            queued = true;
          }
        }
      }
      if (queued && mutationTimer === null) {
        mutationTimer = window.setTimeout(flushPendingMutations, 450);
      }
    });
    if (document.body) {
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    } else {
      document.addEventListener(
        "DOMContentLoaded",
        () => {
          if (document.body) {
            observer.observe(document.body, {
              childList: true,
              subtree: true,
              characterData: true,
            });
          }
        },
        { once: true }
      );
    }
  } catch {
    /* observer unavailable */
  }

  window.addEventListener("popstate", handleNavigation);
  window.addEventListener("hashchange", handleNavigation);
  if (typeof window.navigation !== "undefined" && window.navigation.addEventListener) {
    try {
      window.navigation.addEventListener("navigatesuccess", handleNavigation);
    } catch {
      /* ignore */
    }
  }
})();
