/* Propcinity RERA Dossier — options page. */

const DEFAULT_API_BASE = "https://www.propcinity.in";

const apiBaseInput = document.getElementById("api-base");
const themeSelect = document.getElementById("theme-select");
const autoShowInput = document.getElementById("auto-show");
const saveBtn = document.getElementById("save-btn");
const testBtn = document.getElementById("test-btn");
const resetBtn = document.getElementById("reset-btn");
const statusEl = document.getElementById("status");

function applyTheme(pref) {
  const isDark =
    pref === "dark" ||
    (pref !== "light" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
}

function setStatus(text, kind = "") {
  statusEl.textContent = text;
  statusEl.className = `status ${kind}`.trim();
}

function normalizeBase(value) {
  const raw = String(value || "").trim();
  if (!raw) return DEFAULT_API_BASE;
  try {
    const url = new URL(raw);
    const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocal)) return null;
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

async function load() {
  const stored = await chrome.storage.sync.get({
    apiBase: DEFAULT_API_BASE,
    autoShow: true,
    theme: "auto",
  });
  apiBaseInput.value = stored.apiBase || DEFAULT_API_BASE;
  autoShowInput.checked = stored.autoShow !== false;
  themeSelect.value = stored.theme === "light" || stored.theme === "dark" ? stored.theme : "auto";
  applyTheme(themeSelect.value);
}

themeSelect.addEventListener("change", () => {
  applyTheme(themeSelect.value);
});

document.querySelectorAll("[data-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    apiBaseInput.value = btn.getAttribute("data-preset") || DEFAULT_API_BASE;
    setStatus("Preset filled — click Save settings to apply.");
  });
});

saveBtn.addEventListener("click", async () => {
  const base = normalizeBase(apiBaseInput.value);
  if (!base) {
    setStatus("Enter a valid http(s) URL, e.g. https://www.propcinity.in or http://localhost:3000.", "err");
    return;
  }
  apiBaseInput.value = base;
  const theme = themeSelect.value === "light" || themeSelect.value === "dark" ? themeSelect.value : "auto";
  await chrome.storage.sync.set({
    apiBase: base,
    autoShow: autoShowInput.checked,
    theme,
  });
  applyTheme(theme);
  setStatus("Settings saved.", "ok");
});

resetBtn.addEventListener("click", async () => {
  apiBaseInput.value = DEFAULT_API_BASE;
  autoShowInput.checked = true;
  themeSelect.value = "auto";
  await chrome.storage.sync.set({ apiBase: DEFAULT_API_BASE, autoShow: true, theme: "auto" });
  applyTheme("auto");
  setStatus("Restored defaults.", "ok");
});

testBtn.addEventListener("click", async () => {
  const base = normalizeBase(apiBaseInput.value);
  if (!base) {
    setStatus("Enter a valid http(s) URL first.", "err");
    return;
  }
  testBtn.disabled = true;
  setStatus(`Checking ${base} …`);
  try {
    const res = await fetch(`${base}/api/lookup?q=${encodeURIComponent("P52100090101")}&view=summary`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.project) {
      setStatus(
        `Backend responded with HTTP ${res.status}${data && data.message ? `: ${data.message}` : ""}.`,
        "err"
      );
    } else {
      setStatus(`Connected — ${data.project.name || data.project.reraId} loaded from ${base}.`, "ok");
    }
  } catch {
    setStatus(`Cannot reach ${base}. Is the Propcinity app running?`, "err");
  } finally {
    testBtn.disabled = false;
  }
});

void load();
