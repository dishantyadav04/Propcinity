#!/usr/bin/env node
/**
 * MahaRERA human-in-the-loop capture.
 *
 *   1. Opens Chromium at the official MahaRERA project search (or directly at a
 *      MahaRERA project URL if you pass one). Visible by default; use --headless
 *      for unattended runs that rely on an existing session profile.
 *   2. YOU search and YOU solve the CAPTCHA. This script never reads, solves,
 *      submits, farms, or bypasses the challenge. In headless mode it detects the
 *      challenge and can hand off to a visible window (--headed-fallback).
 *   3. Once you open a project (even if MahaRERA opens it in a new tab), it
 *      records BOTH:
 *        - Every MahaCRITI JSON API response returned to *your* session (keyed by
 *          endpoint name from the URL, with category/role disambiguation), AND
 *        - Structured DOM snapshots (fields, tables, document links) from every
 *          disclosure tab & accordion, so even encrypted or renamed endpoints still
 *          yield complete project data.
 *   4. Writes data/projects/<RERA_ID>.json (or uploads via POST /api/ingest).
 *
 * Deliberately not implemented:
 *   - No CAPTCHA solving/OCR/solver API, no token harvesting, no challenge bypass.
 *   - No project-ID enumeration. One project per run.
 *
 * Usage:
 *   npm run capture                                              # search + solve CAPTCHA manually
 *   npm run capture -- P52100018788                              # pre-fills the search term
 *   npm run capture -- https://maharerait.maharashtra.gov.in/public/project/view/12345
 *   npm run capture -- --headless https://…/public/project/view/12345
 *   npm run capture -- --headless --headed-fallback P52100018788 # headless first, visible on CAPTCHA
 *   npm run capture -- --connect=http://127.0.0.1:9222           # reuse an already-cleared Chrome
 *   npm run capture -- --upload P52100018788                     # POST to /api/ingest
 *   npm run capture -- P52100018788 --no-autowalk                # drive the tabs yourself
 *   npm run capture -- P52100018788 --debug                      # verbose network/DOM logs
 */

import path from "node:path";
import { promises as fs } from "node:fs";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const SEARCH_URL = "https://www.maharera.maharashtra.gov.in/projects-search-result";
const VIEW_URL_RE =
  /\/public\/project\/view\/(\d+)|maharerait\.mahaonline\.gov\.in\/.*ProjectSummaryView|maharera(?:it)?\.maharashtra\.gov\.in\/.*project.*view/i;
const VIEW_ID_RE = /\/public\/project\/view\/(\d+)/i;
const RERA_ID_RE = /\b(P\d{11}|P[RCMP]\d{13})\b/i;
const PORTAL_HOST_RE = /(?:maharera|maharerait|mahaonline|maharashtra\.gov\.in)/i;
const PORTAL_JSON_KEY_RE = /^(get[A-Z]\w*|fetch[A-Z]\w*|complaints)$/;
const STATIC_ASSET_RE =
  /\.(?:js|mjs|css|map|png|jpe?g|gif|svg|ico|webp|woff2?|ttf|eot|otf|pdf|mp4|webm)(?:\?|$)/i;
const IGNORED_PATH_RE =
  /\/(?:assets|i18n|locales|static|fonts|images|favicon|captcha|authenticatePublic|getLoggedInUserDetails|getBankList|getGlobalParamByparamType|getDocumentType)\b/i;

const STORE_DIR = path.join(process.cwd(), "data", "projects");
const HISTORY_DIR = path.join(process.cwd(), "data", "history");
const PROFILE_DIR = path.join(process.cwd(), ".capture-profile");
const DEFAULT_INGEST_URL = "http://localhost:3000/api/admin/rera/ingest";

const PROJECT_PAGE_TIMEOUT_MS = 15 * 60 * 1000;
const TAB_MIN_WAIT_MS = 180;
const TAB_QUIET_MS = 220;
const TAB_MAX_WAIT_MS = 2500;
const CAPTCHA_FAILFAST_MS = 8000;

/** Tab-ish controls only. Never destructive or navigation-away actions. */
const TAB_SELECTORS = [
  "[role='tab']",
  ".mdc-tab",
  ".mat-mdc-tab",
  "mat-tab-label",
  ".mat-tab-label",
  ".nav-tabs .nav-link",
  ".nav-tabs a",
  ".nav-tabs button",
  ".nav-pills .nav-link",
  ".nav-pills a",
  ".nav-pills button",
  "[data-bs-toggle='tab']",
  "[data-toggle='tab']",
  ".p-tabview-nav-link",
  ".mat-step-header",
  ".bs-stepper-header button",
];

const SIDEBAR_SECTION_SELECTORS = [
  ".list-group-item",
  "mat-list-item",
  ".mat-mdc-list-item",
  ".sidebar a",
  ".sidebar button",
  ".side-menu a",
  ".side-menu button",
  ".nav-item a",
  ".nav-item button",
  "aside a",
  "aside button",
];

const KNOWN_SECTION_LABEL_RE =
  /project\s*detail|general\s*detail|promoter|co-?promoter|land|address|geo|building|wing|unit|floor|apartment|parking|sale|inventory|activity|progress|milestone|task|cost|financial|bank|encumbrance|litigation|document|technical|legal|approval|migrated|professional|architect|engineer|chartered|\bca\b|agent|sro|complaint|development|summary/i;

const ACCORDION_SELECTORS = [
  ".mat-expansion-panel-header",
  ".accordion-button",
  "[data-bs-toggle='collapse']",
  "[data-toggle='collapse']",
  ".p-accordion-header-link",
  "details:not([open]) > summary",
];

const UNSAFE_LABEL_RE =
  /withdraw|delete|remove|cancel|submit|pay\b|logout|log out|sign out|reset|login|sign in|register|home\b|back\b|search\b|print\b|download\b|export\b|english|marathi|skip to/i;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Loads key=value pairs from .env.local / .env without overwriting existing env vars. */
async function loadEnvFiles() {
  for (const filename of [".env.local", ".env"]) {
    try {
      const text = await fs.readFile(path.join(process.cwd(), filename), "utf8");
      for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const eq = line.indexOf("=");
        if (eq <= 0) continue;
        const key = line.slice(0, eq).trim();
        let value = line.slice(eq + 1).trim();
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }
        if (!(key in process.env) || !process.env[key]) {
          process.env[key] = value;
        }
      }
    } catch {
      // Optional file
    }
  }
}

function parseArgs(argv) {
  const out = {
    query: "",
    reraIdHint: "",
    directUrl: "",
    autowalk: true,
    autoSave: false,
    upload: false,
    debug: false,
    headless: false,
    headedFallback: false,
    profileDir: PROFILE_DIR,
    channel: "",
    connect: "",
    timeoutMs: PROJECT_PAGE_TIMEOUT_MS,
    token: "",
    api: DEFAULT_INGEST_URL,
    outFile: "",
  };
  for (const arg of argv) {
    if (arg === "--no-autowalk") out.autowalk = false;
    else if (arg === "--auto-save") out.autoSave = true;
    else if (arg === "--upload") out.upload = true;
    else if (arg === "--debug") out.debug = true;
    else if (arg === "--headless") out.headless = true;
    else if (arg === "--headed") out.headless = false;
    else if (arg === "--headed-fallback") out.headedFallback = true;
    else if (arg.startsWith("--profile=")) out.profileDir = arg.slice("--profile=".length).trim();
    else if (arg.startsWith("--profile-dir=")) out.profileDir = arg.slice("--profile-dir=".length).trim();
    else if (arg.startsWith("--channel=")) out.channel = arg.slice("--channel=".length).trim();
    else if (arg.startsWith("--connect=")) out.connect = arg.slice("--connect=".length).trim();
    else if (arg.startsWith("--cdp=")) out.connect = arg.slice("--cdp=".length).trim();
    else if (arg.startsWith("--timeout=")) {
      const seconds = Number(arg.slice("--timeout=".length));
      if (Number.isFinite(seconds) && seconds > 0) out.timeoutMs = seconds * 1000;
    } else if (arg.startsWith("--rera-id=")) out.reraIdHint = arg.slice("--rera-id=".length).trim().toUpperCase();
    else if (arg.startsWith("--token=")) out.token = arg.slice("--token=".length);
    else if (arg.startsWith("--api=")) out.api = arg.slice("--api=".length);
    else if (arg.startsWith("--out-file=")) out.outFile = arg.slice("--out-file=".length).trim();
    else if (!arg.startsWith("-")) {
      const trimmed = arg.trim();
      if (/^https?:\/\//i.test(trimmed)) out.directUrl = trimmed;
      else out.query = trimmed;
    }
  }
  if (out.profileDir) out.profileDir = path.resolve(process.cwd(), out.profileDir);
  else out.profileDir = PROFILE_DIR;
  if (!out.token) out.token = process.env.RERA_INGEST_TOKEN || process.env.CAPTURE_INGEST_TOKEN || "";
  // Headless runs are non-interactive, so there is nobody to press Enter.
  if (out.headless) out.autoSave = true;
  return out;
}

/** Posts the snapshot to the app instead of writing files locally. */
async function uploadSnapshot(envelope, args, log) {
  if (!args.token) {
    console.error(
      "\n  --upload needs a token.\n" +
        "  Provide it via CAPTURE_INGEST_TOKEN in .env.local, or --token=<value>.\n"
    );
    process.exitCode = 1;
    return;
  }

  log(`\n  Uploading to ${args.api} …`);
  let response;
  try {
    response = await fetch(args.api, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${args.token}`,
      },
      body: JSON.stringify(envelope),
    });
  } catch (error) {
    console.error(`\n  Upload failed: ${error?.message || error}`);
    console.error("  Is the app running? Try: npm run dev\n");
    process.exitCode = 1;
    return;
  }

  const text = await response.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text.slice(0, 300) };
  }

  if (!response.ok) {
    console.error(`\n  Rejected (${response.status}): ${body.message || text.slice(0, 300)}\n`);
    process.exitCode = 1;
    return;
  }

  const res = body.result || body;
  log(`  Accepted: ${res.reraId || envelope.reraId} — ${res.projectName || res.name || "unnamed"}`);
  if (res.status === "archived_older" || body.stored === false) {
    log("  Snapshot was older than the stored one, so it was archived, not promoted.");
  } else {
    log("  Stored in Supabase as the current snapshot.");
  }
}

/**
 * Opens the capture browser. `--connect` attaches to an existing Chrome that the
 * operator already cleared through the challenge; otherwise a persistent profile
 * is used so a human-solved session can be reused by later headless runs.
 */
async function openSession(chromium, args, log) {
  if (args.connect) {
    log(`  Connecting to existing browser at ${args.connect} …`);
    const browser = await chromium.connectOverCDP(args.connect);
    const context = browser.contexts()[0];
    if (!context) {
      await browser.close().catch(() => {});
      throw new Error("The CDP endpoint exposed no browser context.");
    }
    return {
      context,
      mode: "cdp",
      close: async () => {
        // Disconnect without killing the operator's browser.
        await browser.close().catch(() => {});
      },
    };
  }

  const context = await chromium.launchPersistentContext(args.profileDir, {
    headless: args.headless,
    viewport: { width: 1400, height: 950 },
    acceptDownloads: false,
    args: [
      "--disable-extensions",
      "--disable-component-extensions-with-background-pages",
      "--disable-background-networking",
      "--disable-sync",
      "--no-first-run",
      "--no-default-browser-check",
      "--metrics-recording-only",
    ],
    ...(args.channel ? { channel: args.channel } : {}),
  });
  return {
    context,
    mode: args.headless ? "headless" : "headed",
    close: async () => {
      await context.close().catch(() => {});
    },
  };
}

function hasPortalTopLevelKeys(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.keys(value).some((k) => PORTAL_JSON_KEY_RE.test(k));
}

/** Extracts the meaningful API endpoint name from a MahaRERA/MahaCRITI URL path. */
function extractEndpointKey(urlString) {
  let parsed;
  try {
    parsed = new URL(urlString);
  } catch {
    return null;
  }

  if (STATIC_ASSET_RE.test(parsed.pathname) || IGNORED_PATH_RE.test(parsed.pathname)) {
    return null;
  }

  const segments = parsed.pathname.split("/").filter(Boolean);
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    const seg = segments[i];
    // Skip pure IDs, UUIDs, RERA IDs, and long encoded tokens in path params
    if (/^\d+$/.test(seg)) continue;
    if (/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(seg)) continue;
    if (RERA_ID_RE.test(seg)) continue;
    if (seg.length > 80) continue;
    // Clean segment to safe key
    const clean = seg.replace(/[^a-zA-Z0-9_-]/g, "");
    if (clean.length >= 3) return clean;
  }
  return null;
}

/**
 * Infers specialized keys expected by normalizeMahaCritiPayload when the same
 * MahaCRITI endpoint is called multiple times with different query/body params
 * (e.g., getUploadedDocuments per category, getProjectProfessionalByType per role).
 */
function inferSpecializedKeys(baseKey, urlString, postData, json) {
  const keys = [baseKey];
  const combinedParams = `${urlString} ${postData || ""}`;
  const respObj = json && typeof json === "object" && "responseObject" in json ? json.responseObject : json;
  const sampleText = Array.isArray(respObj)
    ? JSON.stringify(respObj.slice(0, 3))
    : typeof respObj === "object" && respObj
      ? JSON.stringify(respObj).slice(0, 800)
      : "";

  // Document endpoints
  if (/document/i.test(baseKey) && !/migrated/i.test(baseKey)) {
    const ctx = `${combinedParams} ${sampleText}`.toLowerCase();
    if (/technical/.test(ctx)) keys.push("getUploadedDocuments_Project_Technical");
    else if (/legal/.test(ctx)) keys.push("getUploadedDocuments_Project_Legal");
    else if (/approv/.test(ctx)) keys.push("getUploadedDocuments_Project_Approvals");
    else if (/financ/.test(ctx)) keys.push("getUploadedDocuments_Project_Financial");
  }

  // Professional endpoints
  if (/professional/i.test(baseKey)) {
    const ctx = `${combinedParams} ${sampleText}`.toLowerCase();
    if (/architect|coa/.test(ctx)) keys.push("getProjectProfessionalByType_Architect");
    else if (/engineer|license/.test(ctx)) keys.push("getProjectProfessionalByType_Engineer");
    else if (/chartered|icai|\bca\b/.test(ctx)) keys.push("getProjectProfessionalByType_CA");
  }

  return [...new Set(keys)];
}

/** Checks if a JSON value looks like an encrypted string wrapper rather than plain data. */
function looksEncryptedPayload(json) {
  if (typeof json === "string" && json.length > 60 && /^[A-Za-z0-9+/=_-]+$/.test(json.trim())) {
    return true;
  }
  if (json && typeof json === "object" && !Array.isArray(json)) {
    const keys = Object.keys(json);
    if (keys.length <= 3) {
      const vals = Object.values(json);
      const longB64 = vals.some(
        (v) => typeof v === "string" && v.length > 80 && /^[A-Za-z0-9+/=_-]+$/.test(v.trim())
      );
      const hasPlainObject = vals.some((v) => v && typeof v === "object");
      if (longB64 && !hasPlainObject) return true;
    }
  }
  return false;
}

/** Deduplicates items when concatenating arrays across multiple calls to the same endpoint. */
function mergeArrayItems(existing, incoming) {
  const seen = new Set(existing.map((item) => JSON.stringify(item)));
  const merged = [...existing];
  for (const item of incoming) {
    const sig = JSON.stringify(item);
    if (!seen.has(sig)) {
      seen.add(sig);
      merged.push(item);
    }
  }
  return merged;
}

/** Merges an incoming endpoint response into payload[key] without losing prior records. */
function storeEndpointData(target, key, incoming) {
  const existing = target[key];
  if (!existing) {
    target[key] = incoming;
    return;
  }

  // Both wrapped with responseObject arrays -> concatenate unique entries
  if (
    existing &&
    typeof existing === "object" &&
    incoming &&
    typeof incoming === "object" &&
    Array.isArray(existing.responseObject) &&
    Array.isArray(incoming.responseObject)
  ) {
    target[key] = {
      ...existing,
      ...incoming,
      responseObject: mergeArrayItems(existing.responseObject, incoming.responseObject),
    };
    return;
  }

  // Plain arrays -> concatenate unique entries
  if (Array.isArray(existing) && Array.isArray(incoming)) {
    target[key] = mergeArrayItems(existing, incoming);
    return;
  }

  // Deep-merge objects
  if (
    existing &&
    typeof existing === "object" &&
    !Array.isArray(existing) &&
    incoming &&
    typeof incoming === "object" &&
    !Array.isArray(incoming)
  ) {
    mergePayload(existing, incoming);
    return;
  }

  target[key] = incoming;
}

/** Objects merge deeply; arrays keep unique combined items. */
function mergePayload(target, source) {
  for (const [key, value] of Object.entries(source)) {
    const existing = target[key];
    if (Array.isArray(value)) {
      target[key] = Array.isArray(existing) ? mergeArrayItems(existing, value) : value;
    } else if (
      value &&
      typeof value === "object" &&
      existing &&
      typeof existing === "object" &&
      !Array.isArray(existing)
    ) {
      mergePayload(existing, value);
    } else if (value !== null && value !== undefined && value !== "") {
      target[key] = value;
    }
  }
  return target;
}

/** Extracts structured fields, tables, links, and text lines from the currently rendered page DOM. */
async function extractDomFromPage(page, tabName = "Overview") {
  try {
    return await page.evaluate((currentTab) => {
      const clean = (s) =>
        String(s || "")
          .replace(/\u00a0/g, " ")
          .replace(/\s+/g, " ")
          .trim();

      const isVisible = (el) => {
        if (!el || el.nodeType !== 1) return false;
        if (el.getClientRects().length === 0) return false;
        const style = window.getComputedStyle(el);
        return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
      };

      const findSectionHeading = (el) => {
        let node = el;
        for (let depth = 0; depth < 6 && node; depth += 1) {
          // Check preceding siblings for a heading
          let sib = node.previousElementSibling;
          while (sib) {
            if (/^H[1-6]$/.test(sib.tagName) || sib.matches(".card-header, .panel-heading, .panel-title, .section-title, legend")) {
              const t = clean(sib.innerText);
              if (t && t.length < 120) return t;
            }
            const innerH = sib.querySelector("h1, h2, h3, h4, h5, h6, .card-header, .panel-title, .mat-expansion-panel-header-title");
            if (innerH) {
              const t = clean(innerH.innerText);
              if (t && t.length < 120) return t;
            }
            sib = sib.previousElementSibling;
          }
          const parent = node.parentElement;
          if (parent) {
            const header = parent.querySelector(
              ":scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > h5, :scope > .card-header, :scope > .panel-heading, :scope > .mat-expansion-panel-header, :scope > legend"
            );
            if (header && header !== el && !header.contains(el)) {
              const t = clean(header.innerText);
              if (t && t.length < 120) return t;
            }
          }
          node = parent;
        }
        return currentTab;
      };

      const fields = [];
      const seenField = new Set();
      const pushField = (section, label, value) => {
        const l = clean(label).replace(/[:*]+$/, "").trim();
        const v = clean(value);
        if (!l || !v || l.length > 90 || v.length > 600 || l === v) return;
        const sig = `${l.toLowerCase()}|${v.toLowerCase()}`;
        if (seenField.has(sig)) return;
        seenField.add(sig);
        fields.push({ tab: currentTab, section: clean(section) || currentTab, label: l, value: v });
      };

      // 1. <label> paired with input/select/textarea or next sibling value
      for (const labelEl of document.querySelectorAll("label")) {
        if (!isVisible(labelEl)) continue;
        const labelText = clean(labelEl.innerText);
        if (!labelText || labelText.length > 90) continue;
        const section = findSectionHeading(labelEl);

        let value = "";
        const forId = labelEl.getAttribute("for");
        if (forId) {
          const target = document.getElementById(forId);
          if (target) {
            if (target.tagName === "SELECT") {
              value = clean(target.options?.[target.selectedIndex]?.text || target.value);
            } else if ("value" in target && target.value) {
              value = clean(target.value);
            } else {
              value = clean(target.innerText);
            }
          }
        }

        if (!value) {
          const container = labelEl.closest(
            ".form-group, .mat-form-field, .mat-mdc-form-field, .row, .col, [class*='col-'], .field-row, .detail-row, div"
          );
          if (container) {
            const ctrl = container.querySelector("input, select, textarea");
            if (ctrl) {
              if (ctrl.tagName === "SELECT") {
                value = clean(ctrl.options?.[ctrl.selectedIndex]?.text || ctrl.value);
              } else if (ctrl.type !== "hidden" && ctrl.type !== "checkbox" && ctrl.type !== "radio") {
                value = clean(ctrl.value);
              }
            }
            if (!value) {
              const sib = labelEl.nextElementSibling;
              if (sib && isVisible(sib) && sib.tagName !== "LABEL") {
                value = clean(sib.innerText);
              }
            }
          }
        }

        if (value) pushField(section, labelText, value);
      }

      // 2. Definition lists <dt> / <dd>
      for (const dt of document.querySelectorAll("dt")) {
        if (!isVisible(dt)) continue;
        const dd = dt.nextElementSibling;
        if (dd && dd.tagName === "DD") {
          pushField(findSectionHeading(dt), dt.innerText, dd.innerText);
        }
      }

      // 3. Inline "Label: Value" blocks in <strong>, <b>, <p>, <li>, <div>
      for (const el of document.querySelectorAll("p, li, .detail-item, .info-row")) {
        const strong = el.querySelector(":scope > strong, :scope > b, :scope > .label, :scope > .field-label");
        if (!strong || !isVisible(el)) continue;
        const l = clean(strong.innerText);
        const full = clean(el.innerText);
        if (l && full.startsWith(l)) {
          const v = clean(full.slice(l.length).replace(/^[:\-–—\s]+/, ""));
          if (v) pushField(findSectionHeading(el), l, v);
        }
      }

      // 4. Tables (HTML <table> + Angular Material / ARIA tables)
      const tables = [];
      for (const table of document.querySelectorAll("table")) {
        if (!isVisible(table)) continue;
        const section = findSectionHeading(table);
        const allRows = [...table.querySelectorAll("tr")].filter((tr) => isVisible(tr));
        if (allRows.length === 0) continue;

        // Detect 2-column or 4-column key-value layout tables (<th>Label</th><td>Value</td>)
        const theadCells = [...table.querySelectorAll("thead th, thead td")].map((c) => clean(c.innerText));
        const hasThead = theadCells.filter(Boolean).length > 0;

        let kvCount = 0;
        if (!hasThead) {
          for (const tr of allRows) {
            const cells = [...tr.children].filter((c) => c.tagName === "TH" || c.tagName === "TD");
            if (cells.length === 2 && (cells[0].tagName === "TH" || clean(cells[0].innerText).length < 60)) {
              const firstText = clean(cells[0].innerText);
              const secondText = clean(cells[1].innerText);
              if (firstText && secondText && !/^\d+$/.test(firstText)) {
                pushField(section, firstText, secondText);
                kvCount += 1;
              }
            } else if (cells.length === 4 && cells[0].tagName === "TH" && cells[2].tagName === "TH") {
              pushField(section, cells[0].innerText, cells[1].innerText);
              pushField(section, cells[2].innerText, cells[3].innerText);
              kvCount += 2;
            }
          }
        }

        // Extract as structured data table if it has headers and data rows
        let headers = theadCells;
        let dataStartIndex = 0;
        if (headers.length === 0 && allRows.length >= 2) {
          const firstRowCells = [...allRows[0].children].filter((c) => c.tagName === "TH" || c.tagName === "TD");
          if (firstRowCells.length >= 2 && (firstRowCells.every((c) => c.tagName === "TH") || kvCount === 0)) {
            headers = firstRowCells.map((c) => clean(c.innerText));
            dataStartIndex = 1;
          }
        }

        if (headers.filter(Boolean).length >= 2) {
          const bodyRows = hasThead
            ? [...table.querySelectorAll("tbody tr")].filter((tr) => isVisible(tr))
            : allRows.slice(dataStartIndex);
          const rows = bodyRows
            .map((tr) =>
              [...tr.children]
                .filter((c) => c.tagName === "TD" || c.tagName === "TH")
                .map((c) => {
                  const link = c.querySelector("a[href], button[title]");
                  const txt = clean(c.innerText);
                  if (txt) return txt;
                  if (link) return clean(link.getAttribute("title") || link.getAttribute("href") || "");
                  return "";
                })
            )
            .filter((r) => r.some(Boolean));

          if (rows.length > 0) {
            tables.push({ tab: currentTab, section, headers, rows });
          }
        }
      }

      // Also support ARIA / Angular Material mat-table / cdk-table
      for (const matTable of document.querySelectorAll("mat-table, [role='table']")) {
        if (matTable.tagName === "TABLE" || !isVisible(matTable)) continue;
        const section = findSectionHeading(matTable);
        const headers = [...matTable.querySelectorAll("mat-header-cell, [role='columnheader']")]
          .map((c) => clean(c.innerText))
          .filter(Boolean);
        const rows = [...matTable.querySelectorAll("mat-row, [role='row']")]
          .filter((r) => !r.matches("mat-header-row") && r.querySelector("mat-cell, [role='cell']"))
          .map((r) => [...r.querySelectorAll("mat-cell, [role='cell']")].map((c) => clean(c.innerText)))
          .filter((r) => r.some(Boolean));
        if (headers.length >= 2 && rows.length > 0) {
          tables.push({ tab: currentTab, section, headers, rows });
        }
      }

      // 5. Document / PDF links
      const links = [];
      const seenLinks = new Set();
      for (const a of document.querySelectorAll("a[href]")) {
        const href = a.getAttribute("href") || "";
        const text = clean(a.innerText || a.getAttribute("title") || "");
        if (!/\.pdf\b|viewdoc|download|certificate|dms/i.test(`${href} ${text}`)) continue;
        if (!isVisible(a)) continue;
        const sig = `${text}|${href}`;
        if (!seenLinks.has(sig)) {
          seenLinks.add(sig);
          links.push({ tab: currentTab, section: findSectionHeading(a), text, href });
        }
      }

      // 6. Heading & clean visible text lines
      const heading =
        clean(document.querySelector("h1, h2, .project-name, .project-title")?.innerText) ||
        clean(document.title);
      const textLines = (document.body?.innerText || "")
        .split(/\r?\n/)
        .map(clean)
        .filter((line) => line.length >= 2 && line.length <= 240)
        .slice(0, 350);

      return {
        url: window.location.href,
        title: heading,
        tab: currentTab,
        fields,
        tables,
        links,
        textLines,
      };
    }, tabName);
  } catch {
    return null;
  }
}

const domMergeState = new WeakMap();

function getDomMergeSets(acc) {
  let state = domMergeState.get(acc);
  if (!state) {
    state = {
      fieldSigs: new Set(acc.fields.map((f) => `${f.label.toLowerCase()}|${f.value.toLowerCase()}`)),
      tableSigs: new Set(acc.tables.map((t) => JSON.stringify([t.headers, t.rows]))),
      linkSigs: new Set(acc.links.map((l) => `${l.text}|${l.href}`)),
      lineSet: new Set(acc.textLines),
    };
    domMergeState.set(acc, state);
  }
  return state;
}

function mergeDomSnapshot(acc, snap) {
  if (!snap) return;
  if (snap.url) acc.url = snap.url;
  if (snap.title && (!acc.title || /maharera|project\s*search/i.test(acc.title))) {
    acc.title = snap.title;
  }
  if (snap.tab && !acc.tabsVisited.includes(snap.tab)) {
    acc.tabsVisited.push(snap.tab);
  }

  const { fieldSigs, tableSigs, linkSigs, lineSet } = getDomMergeSets(acc);

  for (const f of snap.fields || []) {
    const sig = `${f.label.toLowerCase()}|${f.value.toLowerCase()}`;
    if (!fieldSigs.has(sig)) {
      fieldSigs.add(sig);
      acc.fields.push(f);
    }
  }

  for (const t of snap.tables || []) {
    const sig = JSON.stringify([t.headers, t.rows]);
    if (!tableSigs.has(sig)) {
      tableSigs.add(sig);
      acc.tables.push(t);
    }
  }

  for (const l of snap.links || []) {
    const sig = `${l.text}|${l.href}`;
    if (!linkSigs.has(sig)) {
      linkSigs.add(sig);
      acc.links.push(l);
    }
  }

  for (const line of snap.textLines || []) {
    if (!lineSet.has(line) && acc.textLines.length < 1000) {
      lineSet.add(line);
      acc.textLines.push(line);
    }
  }
}

/** Tracks inflight portal XHR/fetch requests so waits finish as soon as data arrives. */
function createNetworkTracker() {
  const inflight = new Set();
  let lastActivityAt = 0;

  return {
    onRequest(req) {
      inflight.add(req);
      lastActivityAt = Date.now();
    },
    onActivity() {
      lastActivityAt = Date.now();
    },
    onDone(req) {
      inflight.delete(req);
      lastActivityAt = Date.now();
    },
    async waitQuiet({
      minWaitMs = TAB_MIN_WAIT_MS,
      quietMs = TAB_QUIET_MS,
      maxWaitMs = TAB_MAX_WAIT_MS,
    } = {}) {
      const started = Date.now();
      if (minWaitMs > 0) await sleep(minWaitMs);
      const deadline = started + maxWaitMs;
      while (Date.now() < deadline) {
        if (inflight.size === 0 && Date.now() - lastActivityAt >= quietMs) {
          return;
        }
        await sleep(60);
      }
    },
  };
}

/** Waits briefly for common Angular / Bootstrap loading overlays to finish. */
async function waitForPageSettle(page, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const busy = await page
      .evaluate(() => {
        const spinners = document.querySelectorAll(
          ".spinner-border, .mat-progress-spinner, .mat-mdc-progress-spinner, .ngx-spinner-overlay, .loading-overlay, [aria-busy='true']"
        );
        for (const el of spinners) {
          if (el.getClientRects().length === 0) continue;
          const s = window.getComputedStyle(el);
          if (s.display !== "none" && s.visibility !== "hidden" && s.opacity !== "0") {
            return true;
          }
        }
        return false;
      })
      .catch(() => false);
    if (!busy) break;
    await sleep(80);
  }
}

/** Finds any open tab in the browser context that has reached a MahaRERA project page. */
function findProjectPage(context) {
  for (const p of context.pages()) {
    try {
      const u = p.url();
      if (VIEW_URL_RE.test(u)) return p;
    } catch {
      // Page may have closed
    }
  }
  return null;
}

/** Finds any open tab currently showing the portal's CAPTCHA challenge. */
async function findCaptchaPage(context) {
  for (const p of context.pages()) {
    try {
      if (await isCaptchaVisible(p)) return p;
    } catch {
      // Page may have closed
    }
  }
  return null;
}

/** Checks whether a CAPTCHA prompt is currently blocking the page. */
async function isCaptchaVisible(page) {
  return page
    .evaluate(() => {
      const inputs = document.querySelectorAll(
        "input[name*='captcha' i], input[id*='captcha' i], input[placeholder*='captcha' i], img[src*='captcha' i], .g-recaptcha, iframe[src*='recaptcha']"
      );
      for (const el of inputs) {
        const s = window.getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0) {
          return true;
        }
      }
      const txt = (document.body?.innerText || "").toLowerCase();
      return (
        /enter\s+the\s+captcha|enter\s+captcha|verify\s+captcha|verify\s+you\s+are\s+human|are\s+you\s+a\s+robot|unusual\s+traffic|checking\s+your\s+browser|just\s+a\s+moment/.test(
          txt
        ) && txt.length < 2500
      );
    })
    .catch(() => false);
}

/** Checks whether actual MahaRERA project disclosures have rendered on the page. */
async function isProjectContentReady(page, capturedKeysCount, skipCaptchaCheck = false) {
  if (!skipCaptchaCheck && (await isCaptchaVisible(page))) return false;
  if (capturedKeysCount > 0) return true;
  return page
    .evaluate(() => {
      const txt = (document.body?.innerText || "").toLowerCase();
      const hasProjectWords =
        /project\s*name|registration\s*(no|number)|promoter\s*name|building\s*(name|detail)|proposed\s*date\s*of\s*completion/.test(
          txt
        );
      const hasTablesOrTabs =
        document.querySelectorAll("table, [role='tab'], .mdc-tab, .mat-tab-label, .nav-tabs a").length > 0;
      return hasProjectWords || (hasTablesOrTabs && txt.length > 600);
    })
    .catch(() => false);
}

async function waitForProjectPage(getContext, capturedKeys, log, options = {}) {
  const started = Date.now();
  const timeoutMs = options.timeoutMs || PROJECT_PAGE_TIMEOUT_MS;
  const failFastOnCaptcha =
    typeof options.failFastOnCaptcha === "function"
      ? options.failFastOnCaptcha
      : () => options.failFastOnCaptcha === true;
  let announcedSearch = false;
  let announcedCaptcha = false;
  let captchaSince = 0;
  let handoffTried = false;

  const handleChallenge = async (challengeUrl) => {
    captchaSince ||= Date.now();
    if (!announcedCaptcha) {
      log("\n  CAPTCHA gate detected on MahaRERA.");
      announcedCaptcha = true;
    }
    if (!handoffTried && typeof options.onChallenge === "function") {
      handoffTried = true;
      const handedOff = await options.onChallenge(challengeUrl);
      if (handedOff) {
        captchaSince = 0;
        announcedCaptcha = false;
        return "handoff";
      }
    }
    if (failFastOnCaptcha() && Date.now() - captchaSince > CAPTCHA_FAILFAST_MS) {
      return "blocked";
    }
    return "wait";
  };

  while (Date.now() - started < timeoutMs) {
    const context = getContext();
    const projectPage = findProjectPage(context);

    if (projectPage) {
      await projectPage.bringToFront().catch(() => {});
      await projectPage.waitForLoadState("domcontentloaded").catch(() => {});

      const captchaUp = await isCaptchaVisible(projectPage);
      if (captchaUp) {
        const outcome = await handleChallenge(projectPage.url());
        if (outcome === "blocked") return { page: null, blockedByCaptcha: true };
        if (outcome !== "handoff") await sleep(500);
        continue;
      }
      captchaSince = 0;

      const ready = await isProjectContentReady(projectPage, capturedKeys.size, true);
      if (ready) {
        log(`\n  Project page ready: ${projectPage.url()}`);
        if (options.netTracker) {
          await options.netTracker.waitQuiet({ minWaitMs: 250, quietMs: 300, maxWaitMs: 3000 });
        }
        await waitForPageSettle(projectPage, 2500);
        return { page: projectPage, blockedByCaptcha: false };
      }
    } else {
      // The challenge commonly sits on the search/landing page before a project opens.
      const challengePage = await findCaptchaPage(context);
      if (challengePage) {
        const outcome = await handleChallenge(challengePage.url());
        if (outcome === "blocked") return { page: null, blockedByCaptcha: true };
        if (outcome !== "handoff") await sleep(200);
      }
    }

    if (!announcedSearch && !announcedCaptcha && Date.now() - started > 45_000) {
      log("  Waiting — solve the CAPTCHA and click 'View Details' on the project in the browser window.");
      announcedSearch = true;
    }
    await sleep(250);
  }
  return { page: null, blockedByCaptcha: false };
}

/** Moves the current snapshot aside so the next read can diff against it. */
async function archivePreviousSnapshot(file, reraId) {
  let text;
  try {
    text = await fs.readFile(file, "utf8");
  } catch {
    return null;
  }

  let capturedAt = null;
  try {
    capturedAt = JSON.parse(text).capturedAt ?? null;
  } catch {
    return null;
  }

  const stamp = (capturedAt || new Date().toISOString()).replace(/[:.]/g, "-");
  const dir = path.join(HISTORY_DIR, reraId);
  await fs.mkdir(dir, { recursive: true });
  const target = path.join(dir, `${stamp}.json`);
  await fs.writeFile(target, text, "utf8");
  return path.relative(process.cwd(), target);
}

/** Expands visible accordions/collapsibles on the active tab in a single DOM batch. */
async function expandAccordions(page, tabName, domSnapshot, netTracker) {
  const expanded = await page
    .evaluate(
      ({ selectors, unsafeSource }) => {
        const unsafeRe = new RegExp(unsafeSource, "i");
        const seenEl = new Set();
        let count = 0;

        for (const selector of selectors) {
          for (const el of document.querySelectorAll(selector)) {
            if (count >= 18 || seenEl.has(el)) continue;
            seenEl.add(el);
            if (el.getClientRects().length === 0) continue;
            const st = window.getComputedStyle(el);
            if (st.display === "none" || st.visibility === "hidden" || st.opacity === "0") continue;

            const label = (el.innerText || "").trim().slice(0, 50);
            if (!label || unsafeRe.test(label)) continue;

            const alreadyOpen =
              el.getAttribute("aria-expanded") === "true" ||
              el.classList.contains("mat-expanded") ||
              (!el.classList.contains("collapsed") && el.classList.contains("accordion-button"));
            if (alreadyOpen) continue;

            try {
              el.click();
              count += 1;
            } catch {
              // Ignore non-interactive header
            }
          }
        }
        return count;
      },
      { selectors: ACCORDION_SELECTORS, unsafeSource: UNSAFE_LABEL_RE.source }
    )
    .catch(() => 0);

  if (expanded > 0) {
    if (netTracker) {
      await netTracker.waitQuiet({ minWaitMs: 120, quietMs: 200, maxWaitMs: 1800 });
    } else {
      await sleep(250);
    }
    await waitForPageSettle(page, 1500);
    const snap = await extractDomFromPage(page, tabName);
    mergeDomSnapshot(domSnapshot, snap);
  }
}

/** Clicks disclosure tabs & sidebar sections so the portal issues each section's requests & renders its DOM. */
async function walkTabs(page, domSnapshot, log, netTracker) {
  const seen = new Set();
  let clicks = 0;

  // Always capture the initial active tab first, and record its active label so we don't re-click it.
  const initialActiveLabels = await page
    .evaluate((selectors) => {
      const labels = [];
      for (const selector of selectors) {
        for (const el of document.querySelectorAll(selector)) {
          const isActive =
            el.getAttribute("aria-selected") === "true" ||
            el.classList.contains("active") ||
            el.classList.contains("mdc-tab--active") ||
            el.classList.contains("mat-mdc-tab-active") ||
            el.classList.contains("mat-tab-label-active") ||
            el.classList.contains("p-highlight");
          if (!isActive) continue;
          const label = (el.innerText || "").trim().replace(/\s+/g, " ");
          if (label && label.length <= 65) labels.push(label.toLowerCase());
        }
      }
      return labels;
    }, TAB_SELECTORS)
    .catch(() => []);
  for (const lbl of initialActiveLabels) seen.add(lbl);

  const initialSnap = await extractDomFromPage(page, "Overview");
  mergeDomSnapshot(domSnapshot, initialSnap);
  await expandAccordions(page, "Overview", domSnapshot, netTracker);

  let walkSeq = 0;
  for (let pass = 0; pass < 3; pass += 1) {
    const candidates = await page
      .evaluate(
        ({ tabSelectors, sidebarSelectors, unsafeSource, knownSectionSource, seenLabels, startSeq }) => {
          const unsafeRe = new RegExp(unsafeSource, "i");
          const knownRe = new RegExp(knownSectionSource, "i");
          const seenSet = new Set(seenLabels);
          const visitedEls = new Set();
          const out = [];
          let seq = startSeq;

          const collect = (selectors, requireKnown) => {
            for (const selector of selectors) {
              for (const el of document.querySelectorAll(selector)) {
                if (visitedEls.has(el)) continue;
                visitedEls.add(el);
                if (el.getClientRects().length === 0) continue;
                const st = window.getComputedStyle(el);
                if (st.display === "none" || st.visibility === "hidden" || st.opacity === "0") continue;

                const label = (el.innerText || "").trim().replace(/\s+/g, " ");
                if (!label || label.length > 65) continue;
                if (unsafeRe.test(label)) continue;
                if (requireKnown && !knownRe.test(label)) continue;

                const key = label.toLowerCase();
                if (seenSet.has(key)) continue;

                const href = el.getAttribute("href") || "";
                if (/^https?:\/\//i.test(href) && !href.includes("/project/view/")) continue;

                seenSet.add(key);
                seq += 1;
                const id = String(seq);
                el.setAttribute("data-pl-walk-id", id);
                out.push({ id, label });
              }
            }
          };

          collect(tabSelectors, false);
          collect(sidebarSelectors, true);
          return { out, nextSeq: seq };
        },
        {
          tabSelectors: TAB_SELECTORS,
          sidebarSelectors: SIDEBAR_SECTION_SELECTORS,
          unsafeSource: UNSAFE_LABEL_RE.source,
          knownSectionSource: KNOWN_SECTION_LABEL_RE.source,
          seenLabels: [...seen],
          startSeq: walkSeq,
        }
      )
      .catch(() => ({ out: [], nextSeq: walkSeq }));

    walkSeq = candidates.nextSeq;
    if (candidates.out.length === 0) break;

    for (const item of candidates.out) {
      seen.add(item.label.toLowerCase());
      const loc = page.locator(`[data-pl-walk-id="${item.id}"]`).first();
      const clicked = await loc
        .click({ timeout: 2000 })
        .then(() => true)
        .catch(() => false);
      if (!clicked) continue;

      if (netTracker) {
        await netTracker.waitQuiet();
      } else {
        await sleep(TAB_MIN_WAIT_MS);
      }
      await waitForPageSettle(page, 1500);

      const snap = await extractDomFromPage(page, item.label);
      mergeDomSnapshot(domSnapshot, snap);
      await expandAccordions(page, item.label, domSnapshot, netTracker);

      clicks += 1;
      log(`    · opened "${item.label}"`);
    }
  }

  log(
    `  Walked ${clicks} tab${clicks === 1 ? "" : "s"} — DOM extracted: ${domSnapshot.fields.length} fields, ${domSnapshot.tables.length} tables.`
  );
  return clicks;
}

/** Tries to find a RERA ID from captured API payloads, DOM snapshot, active page, or CLI args. */
function resolveReraId(payload, domSnapshot, pageText, queryArg) {
  const candidates = [];

  // 1. From API general details
  const gen =
    payload.getProjectGeneralDetailsByProjectId?.responseObject ||
    payload.getProjectGeneralDetailsByProjectId ||
    {};
  for (const key of ["projectRegistartionNo", "projectRegistrationNo", "reraRegistrationNo", "reraId"]) {
    if (typeof gen[key] === "string") candidates.push(gen[key]);
  }

  // 2. Scan all JSON text for a RERA ID
  const jsonText = JSON.stringify(payload).slice(0, 40000);
  const jsonMatch = jsonText.match(RERA_ID_RE);
  if (jsonMatch) candidates.push(jsonMatch[1]);

  // 3. From DOM fields & text lines
  for (const f of domSnapshot.fields || []) {
    const m = `${f.value}`.match(RERA_ID_RE);
    if (m) candidates.push(m[1]);
  }
  for (const line of domSnapshot.textLines || []) {
    const m = line.match(RERA_ID_RE);
    if (m) candidates.push(m[1]);
  }

  // 4. From page HTML / visible text
  if (pageText) {
    const m = pageText.match(RERA_ID_RE);
    if (m) candidates.push(m[1]);
  }

  // 5. From CLI query arg
  if (queryArg) candidates.push(queryArg);

  for (const c of candidates) {
    const cleaned = String(c || "").trim().toUpperCase();
    if (/^P[A-Z]{0,2}\d{11,13}$/.test(cleaned)) return cleaned;
  }
  return "";
}

async function main() {
  await loadEnvFiles();
  const args = parseArgs(process.argv.slice(2));

  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    try {
      ({ chromium } = await import("@playwright/test"));
    } catch {
      try {
        ({ chromium } = await import("playwright-core"));
      } catch {
        console.error(
          "\nPlaywright is not installed.\n" +
            "  npm install --save-dev @playwright/test\n" +
            "  npx playwright install chromium\n"
        );
        process.exit(1);
      }
    }
  }

  const log = (line) => console.log(line);
  const rl = createInterface({ input: stdin, output: stdout });

  const payload = {};
  const capturedKeys = new Set();
  const pageUrls = new Set();
  const attachedPages = new WeakSet();
  let encryptedHintShown = false;
  let viewId = null;

  const domSnapshot = {
    capturedAt: new Date().toISOString(),
    url: "",
    title: "",
    tabsVisited: [],
    fields: [],
    tables: [],
    links: [],
    textLines: [],
  };

  const browserLabel = args.connect
    ? `attached CDP browser (${args.connect})`
    : args.headless
      ? "headless Chromium"
      : "a visible Chromium window";

  log("\n  MahaRERA capture — human-in-the-loop");
  log("  ────────────────────────────────────");
  log(`  Browser: ${browserLabel}`);
  if (args.headless) {
    log("  Headless mode reuses the saved profile. It cannot solve a CAPTCHA;");
    log("  any challenge is detected and, with --headed-fallback, handed to a visible window.");
  } else if (args.connect) {
    log("  Reusing the browser session you already cleared through the portal.");
  } else {
    log("  In the browser window:");
  }
  if (args.directUrl) {
    log(`    1. Opening project URL directly: ${args.directUrl}`);
    log(
      args.headless
        ? "    2. If a CAPTCHA is shown, add --headed-fallback to solve it visibly."
        : "    2. Complete any CAPTCHA / verification if shown."
    );
  } else if (args.headless) {
    log("    1. Using the saved session for the search.");
    log("    2. If a CAPTCHA appears, the run stops unless --headed-fallback is set.");
  } else {
    log("    1. Search for the project (RERA ID or name).");
    log("    2. Complete the CAPTCHA yourself.");
    log("    3. Click 'View Details' (even if it opens in a new tab).");
  }
  log("  This script captures BOTH portal JSON responses AND rendered tab data.");
  if (args.query) log(`  Pre-filled search term: ${args.query}`);
  log("");

  let session = await openSession(chromium, args, log);
  let context = session.context;
  let handedOffToHeaded = false;
  const netTracker = createNetworkTracker();

  function isTrackedPortalApiRequest(req) {
    try {
      const url = req.url();
      if (!url.startsWith("http")) return false;
      const resourceType = req.resourceType();
      if (resourceType !== "xhr" && resourceType !== "fetch") return false;
      if (STATIC_ASSET_RE.test(url) || IGNORED_PATH_RE.test(url)) return false;
      return PORTAL_HOST_RE.test(new URL(url).hostname);
    } catch {
      return false;
    }
  }

  function attachPage(targetPage) {
    if (!targetPage || attachedPages.has(targetPage)) return;
    attachedPages.add(targetPage);

    targetPage.on("request", (req) => {
      if (isTrackedPortalApiRequest(req)) netTracker.onRequest(req);
    });
    targetPage.on("requestfinished", (req) => {
      if (isTrackedPortalApiRequest(req)) netTracker.onDone(req);
    });
    targetPage.on("requestfailed", (req) => {
      if (isTrackedPortalApiRequest(req)) netTracker.onDone(req);
    });

    targetPage.on("response", async (response) => {
      try {
        const url = response.url();
        if (!url.startsWith("http")) return;
        const req = response.request();
        const resourceType = req.resourceType();
        if (!["xhr", "fetch", "document", "other"].includes(resourceType)) return;
        if (STATIC_ASSET_RE.test(url) || IGNORED_PATH_RE.test(url)) return;

        const host = new URL(url).hostname;
        if (!PORTAL_HOST_RE.test(host)) return;
        if (resourceType === "xhr" || resourceType === "fetch") netTracker.onActivity();

        const contentType = response.headers()["content-type"] || "";
        const isJsonHeader = /json/i.test(contentType);
        if (!isJsonHeader && resourceType === "document") return;

        const text = await response.text();
        if (!text) return;
        const trimmed = text.trim();
        if (!isJsonHeader && !(trimmed.startsWith("{") || trimmed.startsWith("["))) return;

        let json;
        try {
          json = JSON.parse(trimmed);
        } catch {
          return;
        }

        if (looksEncryptedPayload(json)) {
          if (!encryptedHintShown) {
            encryptedHintShown = true;
            log("    ℹ Portal returned an encrypted XHR payload — rendered DOM capture will collect the data.");
          }
          return;
        }

        // Case 1: Response body itself has top-level MahaCRITI keys (aggregated payload)
        if (hasPortalTopLevelKeys(json)) {
          mergePayload(payload, json);
          for (const key of Object.keys(json)) {
            if (PORTAL_JSON_KEY_RE.test(key)) {
              if (!capturedKeys.has(key)) log(`    ← API: ${key}`);
              capturedKeys.add(key);
            }
          }
          return;
        }

        // Case 2: Standard per-endpoint MahaCRITI JSON response — key it by URL endpoint name
        const baseKey = extractEndpointKey(url);
        if (!baseKey) return;

        const postData = req.postData() || "";
        const targetKeys = inferSpecializedKeys(baseKey, url, postData, json);
        for (const key of targetKeys) {
          storeEndpointData(payload, key, json);
          if (!capturedKeys.has(key)) {
            log(`    ← API: ${key}${args.debug ? ` (${url})` : ""}`);
          }
          capturedKeys.add(key);
        }
      } catch {
        // Aborted or opaque responses are expected.
      }
    });

    targetPage.on("framenavigated", (frame) => {
      if (frame !== targetPage.mainFrame()) return;
      const url = frame.url();
      if (!url.startsWith("http")) return;
      pageUrls.add(url);
      const match = url.match(VIEW_ID_RE);
      if (match) viewId = Number(match[1]);
    });
  }

  // Attach to all pages in the current context AND every new tab/popup.
  function wireContext(targetContext) {
    for (const existingPage of targetContext.pages()) attachPage(existingPage);
    targetContext.on("page", (newPage) => {
      attachPage(newPage);
      if (args.debug) log("  [debug] New browser tab opened — listeners attached.");
    });
  }
  wireContext(context);

  /** Reopens the current challenge URL in a visible profile window (headless → headed). */
  async function handoffToHeaded(challengeUrl) {
    if (!args.headless || !args.headedFallback || args.connect || handedOffToHeaded) return false;
    handedOffToHeaded = true;

    log("  Handing the CAPTCHA gate to a visible Chromium window…");
    const returnUrl = challengeUrl || args.directUrl || SEARCH_URL;
    await session.close();
    args.headless = false;
    session = await openSession(chromium, args, log);
    context = session.context;
    wireContext(context);

    const page = context.pages()[0] ?? (await context.newPage());
    attachPage(page);
    await page.goto(returnUrl, { waitUntil: "domcontentloaded" }).catch(() => {});
    log("  Solve the CAPTCHA in the window; capture resumes automatically.");
    return true;
  }

  const startUrl = args.directUrl || SEARCH_URL;
  const initialPage = context.pages()[0] ?? (await context.newPage());
  attachPage(initialPage);

  // Navigate to direct project URL or search page (with pre-filled query when given)
  await initialPage.goto(startUrl, { waitUntil: "domcontentloaded" }).catch((error) => {
    console.warn(`  Could not open the start page: ${error?.message || error}`);
  });

  // Pre-fill the MahaRERA search input if a RERA ID / project name was passed
  if (args.query && !args.directUrl) {
    const searchSelectors = [
      "input[name='project_name']",
      "input[id*='project']",
      "input[placeholder*='Project' i]",
      "input[placeholder*='RERA' i]",
      "input[type='search']",
    ];
    await initialPage
      .waitForSelector(searchSelectors.join(", "), { timeout: 2000 })
      .catch(() => null);
    await initialPage
      .evaluate(
        ({ term, selectors }) => {
          for (const sel of selectors) {
            const input = document.querySelector(sel);
            if (input && input.offsetParent !== null) {
              input.value = term;
              input.dispatchEvent(new Event("input", { bubbles: true }));
              input.dispatchEvent(new Event("change", { bubbles: true }));
              return true;
            }
          }
          return false;
        },
        { term: args.query, selectors: searchSelectors }
      )
      .catch(() => false);
  }

  const waitResult = await waitForProjectPage(() => context, capturedKeys, log, {
    timeoutMs: args.timeoutMs,
    failFastOnCaptcha: () => args.headless && !args.headedFallback,
    onChallenge: handoffToHeaded,
    netTracker,
  });
  let projectPage = waitResult.page;

  if (waitResult.blockedByCaptcha) {
    console.error(
      "\n  MahaRERA is showing a CAPTCHA and this run is headless.\n" +
        "  Re-run with --headed-fallback to open a visible window for a human,\n" +
        "  or drop --headless to drive the browser yourself.\n"
    );
    await session.close().catch(() => {});
    rl.close();
    process.exitCode = 1;
    return;
  }

  let pollActive = false;
  let manualPoll = null;
  const startManualPoll = () => {
    if (manualPoll || args.autoSave) return;
    pollActive = true;
    manualPoll = setInterval(async () => {
      if (!pollActive) return;
      try {
        const p = findProjectPage(context) || projectPage || context.pages()[0];
        if (!p) return;
        const snap = await extractDomFromPage(p, "Manual Tab");
        mergeDomSnapshot(domSnapshot, snap);
      } catch {
        // Context can be swapped during a headless → headed handoff.
      }
    }, 2500);
  };
  const stopManualPoll = () => {
    pollActive = false;
    if (manualPoll) {
      clearInterval(manualPoll);
      manualPoll = null;
    }
  };

  let walkedAutomatically = false;
  if (projectPage) {
    const idMatch = projectPage.url().match(VIEW_ID_RE);
    if (idMatch) viewId = Number(idMatch[1]);

    if (args.autowalk) {
      log("  Walking disclosure tabs & extracting rendered data…");
      await walkTabs(projectPage, domSnapshot, log, netTracker);
      walkedAutomatically = true;
    } else {
      log("  --no-autowalk enabled: click through the tabs you want, then press Enter.");
      const snap = await extractDomFromPage(projectPage, "Overview");
      mergeDomSnapshot(domSnapshot, snap);
    }

    if (args.autoSave) {
      log("  Finalizing snapshot automatically (--auto-save)…");
      await netTracker.waitQuiet({ minWaitMs: 0, quietMs: 220, maxWaitMs: 900 });
    } else {
      startManualPoll();
      await rl.question("\n  Press Enter to save (or click more tabs first, then press Enter)… ");
    }
  } else {
    const seconds = Math.max(1, Math.round(args.timeoutMs / 1000));
    const duration =
      seconds < 90 ? `${seconds} second${seconds === 1 ? "" : "s"}` : `${Math.round(seconds / 60)} minutes`;
    log(`\n  No MahaRERA project URL was auto-detected within ${duration}.`);
    if (args.headless) {
      console.error("  Headless run stopped without a project page.\n");
      stopManualPoll();
      await session.close().catch(() => {});
      rl.close();
      process.exitCode = 1;
      return;
    }
    if (!args.autoSave) {
      startManualPoll();
      await rl.question("  Press Enter to capture from the currently open tab anyway… ");
    }
    const pages = context.pages();
    projectPage = pages[pages.length - 1] ?? initialPage;
  }

  stopManualPoll();

  // Final DOM extraction pass only when the user may have clicked tabs manually.
  const activePage = findProjectPage(context) || projectPage || context.pages()[0] || initialPage;
  if (activePage) {
    const idMatch = activePage.url().match(VIEW_ID_RE);
    if (idMatch && !viewId) viewId = Number(idMatch[1]);
    if (!walkedAutomatically || !args.autoSave) {
      const finalSnap = await extractDomFromPage(activePage, "Final View");
      mergeDomSnapshot(domSnapshot, finalSnap);
    }
  }

  let reraId = resolveReraId(payload, domSnapshot, "", args.reraIdHint || args.query);
  if (!reraId && activePage) {
    let pageText = "";
    try {
      pageText = await activePage.evaluate(() => document.body?.innerText || "");
    } catch {
      // Window may already be closed.
    }
    reraId = resolveReraId(payload, domSnapshot, pageText, args.reraIdHint || args.query);
  }
  rl.close();

  // Start closing the browser in parallel with serializing/saving the snapshot.
  const closePromise = session.close().catch(() => {});

  if (!reraId) {
    await closePromise;
    console.error(
      "\n  Could not determine the RERA ID from the page or arguments." +
        "\n  Re-run with it explicitly:  npm run capture -- P52100018788\n"
    );
    process.exitCode = 1;
    return;
  }

  const keys = [...capturedKeys].sort();
  const hasDomData = domSnapshot.fields.length > 0 || domSnapshot.tables.length > 0;
  if (hasDomData) {
    domSnapshot.capturedAt = new Date().toISOString();
    payload.__domSnapshot = domSnapshot;
  }

  log(`\n  Project: ${reraId}`);
  if (viewId) log(`  View ID: ${viewId}`);
  log(`  API endpoints captured: ${keys.length}`);
  for (const key of keys) log(`    · ${key}`);
  log(
    `  DOM data captured: ${domSnapshot.fields.length} field(s), ${domSnapshot.tables.length} table(s), ${domSnapshot.links.length} link(s)`
  );

  if (keys.length === 0 && !hasDomData) {
    await closePromise;
    console.error(
      "\n  Neither portal API JSON nor rendered project DOM was captured, so nothing was written.\n" +
        "  Check that you opened the MahaRERA project details page and let it finish loading.\n"
    );
    process.exitCode = 1;
    return;
  }

  const officialUrl =
    (domSnapshot.url && VIEW_URL_RE.test(domSnapshot.url) ? domSnapshot.url : "") ||
    (viewId
      ? `https://maharerait.maharashtra.gov.in/public/project/view/${viewId}`
      : args.directUrl || SEARCH_URL);

  const envelope = {
    reraId,
    capturedAt: new Date().toISOString(),
    source: "manual-capture",
    mahareraViewId: viewId,
    officialUrl,
    notes: `Captured during a ${args.headless ? "headless" : "human-driven"} browser session. API endpoints: ${keys.length}. DOM fields: ${domSnapshot.fields.length}, tables: ${domSnapshot.tables.length}. Pages visited: ${pageUrls.size}.`,
    rawPayload: payload,
  };

  if (args.upload) {
    await Promise.all([uploadSnapshot(envelope, args, log), closePromise]);
    return;
  }

  if (args.outFile) {
    const outPath = path.resolve(args.outFile);
    await fs.mkdir(path.dirname(outPath), { recursive: true });
    await Promise.all([
      fs.writeFile(outPath, `${JSON.stringify(envelope, null, 2)}\n`, "utf8"),
      closePromise,
    ]);
    log(`\n  Captured snapshot written for Supabase ingestion (${reraId}).\n`);
    return;
  }

  await fs.mkdir(STORE_DIR, { recursive: true });
  const file = path.join(STORE_DIR, `${reraId}.json`);
  const archived = await archivePreviousSnapshot(file, reraId);
  if (archived) log(`  Previous snapshot archived: ${archived}`);

  await Promise.all([
    fs.writeFile(file, `${JSON.stringify(envelope, null, 2)}\n`, "utf8"),
    closePromise,
  ]);

  log(`\n  Saved: data/projects/${reraId}.json`);
  if (archived) {
    log("  Two snapshots exist, so a changelog will be diffed automatically.");
  }
  log(`  Open it at: http://localhost:3050/project/${reraId}\n`);
}

main().catch((error) => {
  console.error("\n  Capture failed:", error?.message || error, "\n");
  process.exitCode = 1;
});
