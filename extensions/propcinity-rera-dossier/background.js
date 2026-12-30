/* Propcinity RERA Dossier — background service worker.
 * Proxies lookups to the Propcinity app (default https://www.propcinity.in) so
 * content scripts on HTTPS property portals never hit mixed-content or CORS problems.
 */

const DEFAULT_API_BASE = "https://www.propcinity.in";
const RERA_EXACT = /^P(?:\d{11}|[RCMP]\d{13})$/;
// Aligned with the server's snapshot freshness: full dossiers 6h, partial summaries 30m.
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const PARTIAL_CACHE_TTL_MS = 30 * 60 * 1000;
const SESSION_CACHE_PREFIX = "pc_cache_v5:";
const MAX_MEM_CACHE = 64;
const lookupCache = new Map(); // `${apiBase}|${reraId}` -> { at, data }
const inFlightLookups = new Map(); // `${cacheKey}|${refresh ? 1 : 0}` -> Promise

function isCacheEntryFresh(entry, now) {
  if (!entry || !entry.data) return false;
  const isPartial = entry.data?.project?.fieldCompleteness === "partial";
  const ttl = isPartial ? PARTIAL_CACHE_TTL_MS : CACHE_TTL_MS;
  return now - entry.at < ttl;
}

function setMemCache(key, entry) {
  if (lookupCache.has(key)) lookupCache.delete(key);
  lookupCache.set(key, entry);
  while (lookupCache.size > MAX_MEM_CACHE) {
    const oldest = lookupCache.keys().next().value;
    if (oldest === undefined) break;
    lookupCache.delete(oldest);
  }
}

async function getCachedLookup(cacheKey) {
  const now = Date.now();
  const mem = lookupCache.get(cacheKey);
  if (isCacheEntryFresh(mem, now)) {
    return mem.data;
  }
  if (chrome.storage && chrome.storage.session) {
    try {
      const storageKey = SESSION_CACHE_PREFIX + cacheKey;
      const stored = await chrome.storage.session.get(storageKey);
      const entry = stored && stored[storageKey];
      if (isCacheEntryFresh(entry, now)) {
        setMemCache(cacheKey, entry);
        return entry.data;
      }
    } catch {
      /* session storage unavailable */
    }
  }
  return null;
}

async function putCachedLookup(cacheKey, data) {
  const entry = { at: Date.now(), data };
  setMemCache(cacheKey, entry);
  if (chrome.storage && chrome.storage.session) {
    try {
      await chrome.storage.session.set({ [SESSION_CACHE_PREFIX + cacheKey]: entry });
    } catch {
      /* ignore session quota errors */
    }
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const current = await chrome.storage.sync.get(["apiBase", "autoShow", "theme"]);
  const defaults = {};
  if (!current.apiBase) defaults.apiBase = DEFAULT_API_BASE;
  if (typeof current.autoShow !== "boolean") defaults.autoShow = true;
  if (!current.theme) defaults.theme = "auto";
  if (Object.keys(defaults).length > 0) {
    await chrome.storage.sync.set(defaults);
  }
});

async function getApiBase() {
  const stored = await chrome.storage.sync.get({ apiBase: DEFAULT_API_BASE });
  const raw = String(stored.apiBase || DEFAULT_API_BASE).trim();
  return (raw || DEFAULT_API_BASE).replace(/\/+$/, "");
}

function friendlyNetworkError(error, apiBase) {
  if (error && error.status) {
    // An HTTP error from Propcinity's API already carries its own actionable message.
    return error.message || `Propcinity lookup failed (HTTP ${error.status}).`;
  }
  if (error && error.name === "AbortError") {
    return `Propcinity at ${apiBase} took too long to respond. Check that the app is running and try again.`;
  }
  if (error && (error.name === "TypeError" || /fetch|network/i.test(String(error.message)))) {
    return `Cannot reach Propcinity at ${apiBase}. Check your connection or point Settings at your Propcinity URL (e.g. http://localhost:3000 for local development), then retry.`;
  }
  return error && error.message ? error.message : "Lookup failed.";
}

async function lookupRera(rawReraId, options = {}) {
  const reraId = String(rawReraId || "").trim().toUpperCase();
  if (!RERA_EXACT.test(reraId)) {
    return {
      ok: false,
      error: "invalid_rera",
      message: "That does not look like a Maharashtra RERA number (e.g. P52100018529 or PR1260002400020).",
    };
  }

  const apiBase = await getApiBase();
  const cacheKey = `${apiBase}|${reraId}`;
  const refresh = Boolean(options.refresh);

  if (!refresh && !options.force) {
    const cachedData = await getCachedLookup(cacheKey);
    if (cachedData) {
      return { ok: true, data: cachedData, cached: true };
    }
  }

  const flightKey = `${cacheKey}|${refresh ? 1 : 0}`;
  const existing = inFlightLookups.get(flightKey);
  if (existing) return existing;

  const task = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60_000);
    try {
      const url = `${apiBase}/api/lookup?q=${encodeURIComponent(reraId)}&view=summary${refresh ? "&refresh=1" : ""}`;
      const res = await fetch(url, {
        method: "GET",
        headers: { accept: "application/json" },
        cache: "no-store",
        signal: controller.signal,
      });
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok) {
        const err = new Error(
          (data && data.message) || `Propcinity lookup failed (HTTP ${res.status}).`
        );
        err.code = (data && data.error) || "http_error";
        err.status = res.status;
        throw err;
      }
      if (!data || !data.project) {
        throw new Error("Propcinity returned an empty project dossier.");
      }
      const result = { ...data, apiBase };
      await putCachedLookup(cacheKey, result);
      return { ok: true, data: result, cached: false };
    } catch (error) {
      return {
        ok: false,
        error: (error && error.code) || (error && error.name === "AbortError" ? "timeout" : "unreachable"),
        status: error && error.status,
        message: friendlyNetworkError(error, apiBase),
        apiBase,
      };
    } finally {
      clearTimeout(timer);
      inFlightLookups.delete(flightKey);
    }
  })();

  inFlightLookups.set(flightKey, task);
  return task;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object") return false;

  if (message.type === "propelder:lookup") {
    lookupRera(message.reraId, { refresh: Boolean(message.refresh), force: Boolean(message.force) })
      .then(sendResponse)
      .catch((error) => sendResponse({ ok: false, message: String(error && error.message ? error.message : error) }));
    return true;
  }

  if (message.type === "propelder:open") {
    (async () => {
      const apiBase = await getApiBase();
      let apiOrigin = "";
      try {
        apiOrigin = new URL(apiBase).origin;
      } catch {
        apiOrigin = "";
      }
      const isSafeInternalPath = (p) =>
        typeof p === "string" && p.startsWith("/") && !p.startsWith("//") && !p.startsWith("/\\");

      let target = typeof message.url === "string" ? message.url : "";
      if (!target) {
        const reraId = String(message.reraId || "").trim().toUpperCase();
        const cleanTab =
          typeof message.tab === "string" && /^[a-z]+$/i.test(message.tab)
            ? message.tab.toLowerCase()
            : "";

        let propcinityPath = isSafeInternalPath(message.propcinityPath)
          ? message.propcinityPath
          : null;
        let hasCachedResolution = propcinityPath !== null || message.propcinityPath === null;

        if (!propcinityPath && reraId) {
          const cachedData = await getCachedLookup(`${apiBase}|${reraId}`);
          if (cachedData && "propcinityProject" in cachedData) {
            hasCachedResolution = true;
            if (
              cachedData.propcinityProject &&
              isSafeInternalPath(cachedData.propcinityProject.path)
            ) {
              propcinityPath = cachedData.propcinityProject.path;
            }
          }
        }

        if (propcinityPath) {
          const qs = new URLSearchParams();
          if (reraId) qs.set("reraId", reraId);
          if (cleanTab) qs.set("reraTab", cleanTab);
          const queryStr = qs.toString();
          target = `${apiBase}${propcinityPath}${queryStr ? `?${queryStr}` : ""}#rera`;
        } else if (reraId) {
          const qs = new URLSearchParams();
          if (!hasCachedResolution) qs.set("from", "ext");
          if (cleanTab) qs.set("tab", cleanTab);
          const queryStr = qs.toString();
          target = `${apiBase}/rera/${encodeURIComponent(reraId)}${queryStr ? `?${queryStr}` : ""}`;
        } else {
          target = `${apiBase}/rera`;
        }
      }
      try {
        const parsed = new URL(target);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          throw new Error("Only http(s) URLs can be opened.");
        }
        const allowedHosts = new Set(["maharerait.maharashtra.gov.in", "www.maharera.maharashtra.gov.in"]);
        if (parsed.origin !== apiOrigin && !allowedHosts.has(parsed.hostname.toLowerCase())) {
          throw new Error("Blocked navigation to an untrusted origin.");
        }
        await chrome.tabs.create({ url: parsed.toString() });
        sendResponse({ ok: true, url: parsed.toString() });
      } catch (error) {
        sendResponse({ ok: false, message: String(error && error.message ? error.message : error) });
      }
    })();
    return true;
  }

  if (message.type === "propelder:getConfig") {
    getApiBase()
      .then((apiBase) => sendResponse({ ok: true, apiBase }))
      .catch((error) => sendResponse({ ok: false, message: String(error) }));
    return true;
  }

  return false;
});
