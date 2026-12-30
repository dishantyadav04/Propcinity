/* Propcinity RERA Dossier — toolbar popup. */

const RERA_EXACT = /^P(?:\d{11}|[RCMP]\d{13})$/;

const ICON_SUN =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';
const ICON_MOON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';

const els = {
  apiBase: document.getElementById("api-base"),
  backendState: document.getElementById("backend-state"),
  detected: document.getElementById("detected"),
  form: document.getElementById("check-form"),
  input: document.getElementById("rera-input"),
  checkBtn: document.getElementById("check-btn"),
  message: document.getElementById("message"),
  result: document.getElementById("result"),
  openOptions: document.getElementById("open-options"),
  openReraHub: document.getElementById("open-rera-hub"),
  themeToggle: document.getElementById("theme-toggle"),
};

let themePref = "auto";
let configuredApiBase = "";

function resolveIsDark() {
  if (themePref === "dark") return true;
  if (themePref === "light") return false;
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyTheme() {
  const dark = resolveIsDark();
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  if (els.themeToggle) {
    els.themeToggle.innerHTML = dark ? ICON_SUN : ICON_MOON;
    els.themeToggle.title = dark ? "Switch to light theme" : "Switch to dark theme";
  }
}

chrome.storage.sync.get({ theme: "auto" }, (stored) => {
  themePref = stored && (stored.theme === "dark" || stored.theme === "light") ? stored.theme : "auto";
  applyTheme();
});

if (els.themeToggle) {
  els.themeToggle.addEventListener("click", () => {
    themePref = resolveIsDark() ? "light" : "dark";
    applyTheme();
    chrome.storage.sync.set({ theme: themePref });
  });
}

function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const NUM_FMT = new Intl.NumberFormat("en-IN");
const DATE_FMT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });

function fmtNum(value) {
  return NUM_FMT.format(Number(value || 0));
}

function fmtDate(iso) {
  if (!iso) return "Not reported";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return DATE_FMT.format(d);
}

function showMessage(text, kind = "error") {
  if (!text) {
    els.message.hidden = true;
    els.message.textContent = "";
    return;
  }
  els.message.hidden = false;
  els.message.className = kind === "info" ? "message info" : "message";
  els.message.textContent = text;
}

function openDossier(reraId, propcinityPath) {
  chrome.runtime.sendMessage(
    {
      type: "propelder:open",
      reraId,
      ...(propcinityPath !== undefined ? { propcinityPath } : {}),
    },
    () => void chrome.runtime.lastError,
  );
}

function svgMiniRing(pct, color, label, sub, known = true) {
  const r = 20;
  const c = 2 * Math.PI * r;
  const clean = known ? Math.max(0, Math.min(100, Number(pct || 0))) : 0;
  const offset = c * (1 - clean / 100);
  return `<div class="gauge">
    <div class="ring-wrap">
      <svg viewBox="0 0 50 50" class="ring" aria-hidden="true">
        <circle cx="25" cy="25" r="${r}" fill="none" stroke="var(--surface-raised)" stroke-width="5" />
        ${
          known && clean > 0
            ? `<circle cx="25" cy="25" r="${r}" fill="none" stroke="${esc(color)}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 25 25)" />`
            : ""
        }
      </svg>
      <span class="ring-val">${known ? `${Math.round(clean)}%` : "—"}</span>
    </div>
    <div class="gauge-label">${esc(label)}</div>
    <div class="gauge-sub">${esc(sub)}</div>
  </div>`;
}

function renderResult(data) {
  const project = data.project;
  const propcinityProject = data.propcinityProject || null;
  const totalUnits = Number(project.totalUnits || 0);
  const soldUnits = Number(project.soldUnits || 0);
  const soldPct = totalUnits > 0 ? Math.round((soldUnits / totalUnits) * 100) : 0;
  const progress = Array.isArray(project.constructionProgress) ? project.constructionProgress : [];
  const hasProgress = progress.length > 0;
  const avgProgress = hasProgress
    ? Math.round(progress.reduce((s, b) => s + Number(b.overallMilestonePct || 0), 0) / progress.length)
    : 0;

  const fin = project.financialsSummary || null;
  const hasCosts = Boolean(fin && Number(fin.estimatedCostInr || 0) > 0);
  const costPct = hasCosts ? Number(fin.costUtilPct || 0) : 0;

  const orig = project.originalCompletionDate;
  const rev = project.revisedCompletionDate;
  const diffDays = orig && rev ? Math.round((Date.parse(rev) - Date.parse(orig)) / 86_400_000) : null;
  const extended = Boolean(diffDays != null && Number.isFinite(diffDays) && diffDays > 0);
  let timelineLabel = "Not reported";
  let timelineTone = "";
  if (diffDays != null && Number.isFinite(diffDays)) {
    if (extended) {
      const mo = Math.max(1, Math.round(diffDays / 30.44));
      const delta = mo >= 12 ? `+${(mo / 12).toFixed(1).replace(/\.0$/, "")} yr` : `+${mo} mo`;
      timelineLabel = `Extended (${delta})`;
      timelineTone = "warn";
    } else {
      timelineLabel = "On Schedule";
      timelineTone = "";
    }
  }

  const complaintCount = project.complaintsSummary
    ? project.complaintsSummary.total
    : Array.isArray(project.complaints)
      ? project.complaints.length
      : 0;
  const escalatedCount = project.complaintsSummary
    ? project.complaintsSummary.escalated
    : Array.isArray(project.complaints)
      ? project.complaints.filter((c) => c.isEscalated).length
      : 0;
  const litigationCount = project.litigationsSummary
    ? project.litigationsSummary.total
    : Array.isArray(project.litigations)
      ? project.litigations.length
      : 0;
  const injunctionCount = project.litigationsSummary
    ? project.litigationsSummary.injunctions
    : Array.isArray(project.litigations)
      ? project.litigations.filter((l) => l.injunctionPassed).length
      : 0;
  const docsCount = Number(project.documentsCount || 0);
  const totalBuildings = Number(project.totalBuildings || progress.length || 0);

  const statusTone =
    project.status === "Active"
      ? ""
      : project.status === "Revoked" || project.status === "Under Abeyance"
        ? "danger"
        : "warn";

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
  const safeComplaintCount = Number(complaintCount) || 0;
  const safeLitigationCount = Number(litigationCount) || 0;
  const safeDocsCount = Number(docsCount) || 0;
  const primaryLabel = propcinityProject
    ? "View Project on Propcinity ↗"
    : "Open Full RERA Dossier ↗";

  els.result.innerHTML = `<div class="result">
    <div class="result-strip">
      <div class="result-strip-left">
        <span style="font-size:10px;color:var(--text-muted)">RERA No.</span>
        <span class="mono">${esc(project.reraId)}</span>
        <span class="badge ${statusTone}">${esc(project.status || "Unknown")}</span>
      </div>
      ${
        propcinityProject
          ? '<span class="badge propcinity">On Propcinity</span>'
          : project.projectType
            ? `<span class="tag">${esc(project.projectType)}</span>`
            : ""
      }
    </div>
    <div>
      <div class="result-name">${esc(project.name || "Project")}</div>
      <div class="result-sub">${esc(project.builderBrand || project.promoterRawName || "Promoter not reported")}</div>
    </div>
    <div class="gauges">
      ${svgMiniRing(soldPct, "var(--success)", "Units Sold", totalUnits > 0 ? `${fmtNum(soldUnits)}/${fmtNum(totalUnits)}` : "—", totalUnits > 0)}
      ${svgMiniRing(avgProgress, avgProgress >= 75 ? "var(--success)" : "var(--primary-strong)", "Construction", totalBuildings > 0 ? `${totalBuildings} bldg` : "—", hasProgress)}
      ${svgMiniRing(costPct, "var(--text)", "Cost Spent", hasCosts ? `${Math.round(costPct)}%` : "—", hasCosts)}
    </div>
    <div class="tl-box">
      <div class="tl-top">
        <span style="font-weight:600;color:var(--text-sec)">Possession Timeline</span>
        <span class="badge ${timelineTone}">${esc(timelineLabel)}</span>
      </div>
      <div class="tl-dates">
        <span>Orig <strong>${esc(fmtDate(orig))}</strong></span>
        <span>Target <strong>${esc(fmtDate(rev))}</strong></span>
      </div>
    </div>
    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-label">Complaints</div>
        <div class="kpi-value ${escalatedCount > 0 ? "danger" : safeComplaintCount > 0 ? "warn" : "good"}">${safeComplaintCount}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Litigations</div>
        <div class="kpi-value ${injunctionCount > 0 ? "danger" : safeLitigationCount > 0 ? "warn" : "good"}">${safeLitigationCount}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Docs</div>
        <div class="kpi-value">${safeDocsCount}</div>
      </div>
    </div>
    <div class="result-actions">
      <button type="button" class="primary" id="open-full-btn">${primaryLabel}</button>
      <a class="btn" href="${esc(safeOfficialUrl)}" target="_blank" rel="noreferrer">MahaRERA ↗</a>
    </div>
  </div>`;

  const openFullBtn = document.getElementById("open-full-btn");
  if (openFullBtn) {
    openFullBtn.addEventListener("click", () => {
      openDossier(project.reraId, propcinityProject ? propcinityProject.path : null);
    });
  }
}

function renderLoadingSkeleton(reraId) {
  els.result.innerHTML = `<div class="result" role="status" aria-live="polite" aria-label="Loading MahaRERA dossier">
    <div class="skel-status">
      <span class="spinner" aria-hidden="true"></span>
      <span>Fetching live MahaRERA dossier for <span class="mono">${esc(reraId)}</span>…</span>
    </div>
    <div class="result-strip" aria-hidden="true">
      <div class="skel skel-line" style="width: 55%"></div>
      <div class="skel skel-line" style="width: 22%"></div>
    </div>
    <div aria-hidden="true" style="display:flex;flex-direction:column;gap:6px">
      <div class="skel skel-line lg" style="width: 72%"></div>
      <div class="skel skel-line sm" style="width: 52%"></div>
    </div>
    <div class="gauges" aria-hidden="true">
      ${[0, 1, 2]
        .map(
          () => `<div class="gauge">
            <div class="skel skel-ring"></div>
            <div class="skel skel-line sm" style="width: 66%; margin-top: 6px"></div>
            <div class="skel skel-line sm" style="width: 44%; margin-top: 4px"></div>
          </div>`
        )
        .join("")}
    </div>
    <div class="tl-box" aria-hidden="true" style="display:flex;flex-direction:column;gap:6px">
      <div class="tl-top">
        <div class="skel skel-line sm" style="width: 38%"></div>
        <div class="skel skel-line sm" style="width: 24%"></div>
      </div>
      <div class="skel" style="height: 8px; width: 100%; border-radius: 999px"></div>
    </div>
    <div class="kpi-grid" aria-hidden="true">
      ${[0, 1, 2]
        .map(
          () => `<div class="kpi" style="display:flex;flex-direction:column;gap:5px">
            <div class="skel skel-line sm" style="width: 65%"></div>
            <div class="skel skel-line lg" style="width: 35%"></div>
          </div>`
        )
        .join("")}
    </div>
    <div class="result-actions" aria-hidden="true">
      <div class="skel" style="flex: 1; height: 30px"></div>
      <div class="skel" style="width: 82px; height: 30px"></div>
    </div>
  </div>`;
}

function lookup(reraId) {
  const id = String(reraId || "").trim().toUpperCase();
  if (!RERA_EXACT.test(id)) {
    showMessage("Enter a valid Maharashtra RERA number, e.g. PR1260002400020 or P52100018529.");
    return;
  }
  els.checkBtn.disabled = true;
  els.checkBtn.textContent = "Checking…";
  showMessage("");
  renderLoadingSkeleton(id);
  chrome.runtime.sendMessage({ type: "propelder:lookup", reraId: id }, (response) => {
    els.checkBtn.disabled = false;
    els.checkBtn.textContent = "Inspect";
    if (chrome.runtime.lastError) {
      els.result.innerHTML = "";
      showMessage("Extension background worker is unavailable. Reload the extension and retry.");
      return;
    }
    if (!response || !response.ok) {
      els.result.innerHTML = "";
      showMessage((response && response.message) || "Lookup failed.");
      return;
    }
    showMessage("");
    renderResult(response.data);
  });
}

async function initDetected() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (!tab || typeof tab.id !== "number") throw new Error("no tab");
    const response = await chrome.tabs.sendMessage(tab.id, { type: "propelder:getDetected" });
    const ids = response && Array.isArray(response.ids) ? response.ids : [];
    if (ids.length === 0) {
      els.detected.innerHTML =
        '<div class="detected-empty">No RERA number found on this page yet. Open a listing on MagicBricks, Housing.com, 99acres or another portal, or inspect a number below.</div>';
      return;
    }
    els.detected.innerHTML = ids
      .map(
        (id) => `<div class="detected-row">
          <span class="mono">${esc(id)}</span>
          <div class="row-actions">
            <button type="button" class="dark" data-review="${esc(id)}">Summary</button>
            <button type="button" class="primary" data-dossier="${esc(id)}">View Full ↗</button>
          </div>
        </div>`
      )
      .join("");
    els.detected.querySelectorAll("[data-review]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-review");
        chrome.tabs.sendMessage(tab.id, { type: "propelder:activate", reraId: id }, () => {
          void chrome.runtime.lastError;
          window.close();
        });
      });
    });
    els.detected.querySelectorAll("[data-dossier]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-dossier");
        openDossier(id);
        window.close();
      });
    });
  } catch {
    els.detected.innerHTML =
      '<div class="detected-empty">Page scanning is paused here (Chrome internal page or Propcinity itself). Check any RERA number manually below.</div>';
  }
}

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  lookup(els.input.value);
});

els.openOptions.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

if (els.openReraHub) {
  els.openReraHub.addEventListener("click", () => {
    const base = configuredApiBase || "https://www.propcinity.in";
    chrome.runtime.sendMessage({ type: "propelder:open", url: `${base}/rera` }, () => {
      void chrome.runtime.lastError;
      window.close();
    });
  });
}

chrome.runtime.sendMessage({ type: "propelder:getConfig" }, (response) => {
  if (response && response.ok) {
    configuredApiBase = response.apiBase;
    els.apiBase.textContent = response.apiBase;
    const isLocal = response.apiBase.includes("localhost") || response.apiBase.includes("127.0.0.1");
    els.backendState.textContent = isLocal ? "Local" : "Live";
    els.backendState.hidden = false;
  } else {
    els.apiBase.textContent = "not configured";
  }
});

void initDetected();
