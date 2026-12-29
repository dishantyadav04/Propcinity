/* global chrome */

const SEARCH_URL = 'https://www.maharera.maharashtra.gov.in/projects-search-result'
const HOUSIEY_URL = 'https://housiey.com/projects'

function normalizeOrigin(raw) {
  if (!raw || typeof raw !== 'string') return ''
  try {
    const u = new URL(raw.trim())
    return u.origin
  } catch {
    return ''
  }
}

async function getConfig() {
  const stored = await chrome.storage.local.get([
    'propcinityOrigin',
    'ingestToken',
    'lastSync',
  ])
  return {
    propcinityOrigin: normalizeOrigin(stored.propcinityOrigin || ''),
    ingestToken: String(stored.ingestToken || '').trim(),
    lastSync: stored.lastSync || null,
  }
}

function isAdminUrl(u) {
  const host = u.hostname.toLowerCase()
  return host === 'admin.propcinity.in' || host === 'admin.localhost' || host.startsWith('admin.')
}

async function findAdminTab(origin, preferredPrefix) {
  const tabs = await chrome.tabs.query({})
  const matching = tabs.filter((t) => {
    if (!t.url) return false
    try {
      const u = new URL(t.url)
      if (origin && u.origin !== origin) return false
      return isAdminUrl(u)
    } catch {
      return false
    }
  })
  if (preferredPrefix) {
    const preferred = matching.find((t) => {
      try {
        return new URL(t.url).pathname.startsWith(preferredPrefix)
      } catch {
        return false
      }
    })
    if (preferred) return preferred
  }
  return matching[0] || null
}

async function postToPropcinity({ endpoint, payload, preferredAdminPrefix, relayType, notifyType }) {
  const { propcinityOrigin: savedOrigin, ingestToken } = await getConfig()
  const adminTab = await findAdminTab(savedOrigin, preferredAdminPrefix)
  const fallbackAdminTab = adminTab || (await findAdminTab('', preferredAdminPrefix))
  const resolvedTab = adminTab || fallbackAdminTab

  // Auto-learn the admin origin from any open /admin tab even if it wasn't refreshed after extension reload.
  let propcinityOrigin = savedOrigin
  if (!propcinityOrigin && resolvedTab?.url) {
    propcinityOrigin = normalizeOrigin(resolvedTab.url)
    if (propcinityOrigin) {
      await chrome.storage.local.set({ propcinityOrigin })
    }
  }

  // Also check any open admin tab if no matching origin was saved yet.
  if (!propcinityOrigin) {
    const allTabs = await chrome.tabs.query({})
    const propTab = allTabs.find((t) => {
      if (!t.url) return false
      try {
        const u = new URL(t.url)
        return isAdminUrl(u)
      } catch {
        return false
      }
    })
    if (propTab?.url) {
      propcinityOrigin = normalizeOrigin(propTab.url)
    }
  }

  // Prefer same-origin relay through an open admin tab so admin session cookies work with zero extra config.
  if (resolvedTab?.id) {
    try {
      const relayRes = await chrome.tabs.sendMessage(resolvedTab.id, {
        type: relayType,
        endpoint,
        payload,
      })
      if (relayRes && relayRes.ok) {
        const origin = normalizeOrigin(resolvedTab.url) || propcinityOrigin
        return { ...relayRes, origin }
      }
      if (relayRes && relayRes.error) {
        return relayRes
      }
    } catch {
      // Tab was probably open before the extension was reloaded — fall through to direct fetch with credentials.
    }
  }

  if (!propcinityOrigin) {
    return {
      ok: false,
      needsOrigin: true,
      error:
        'Set your Propcinity Admin URL below (e.g. https://admin.propcinity.in) or refresh your open admin tab once so the extension knows where to send the draft.',
    }
  }

  const headers = { 'Content-Type': 'application/json' }
  if (ingestToken) {
    headers.Authorization = `Bearer ${ingestToken}`
  }

  try {
    const res = await fetch(`${propcinityOrigin}${endpoint}`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(payload),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      return {
        ok: false,
        error:
          res.status === 401
            ? `Not signed in on ${propcinityOrigin}. Refresh your logged-in admin tab once (or add RERA_INGEST_TOKEN in the extension popup).`
            : body.error || `Server rejected request (HTTP ${res.status}).`,
      }
    }

    if (resolvedTab?.id && notifyType) {
      chrome.tabs
        .sendMessage(resolvedTab.id, { type: notifyType, data: body })
        .catch(() => {})
    }

    return { ok: true, data: body, origin: propcinityOrigin }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error sending data to Propcinity.',
    }
  }
}

async function ingestReraEnvelope(envelope) {
  const res = await postToPropcinity({
    endpoint: '/api/admin/rera/ingest',
    payload: envelope,
    preferredAdminPrefix: '/rera',
    relayType: 'PROPCINITY_RELAY_POST',
    notifyType: 'PROPCINITY_RERA_NOTIFY_SYNCED',
  })
  if (!res.ok) return res

  const result = res.data?.result || res.result || { reraId: envelope.reraId, changesCount: 0 }
  await chrome.storage.local.set({
    lastSync: {
      kind: 'rera',
      label: result.reraId || envelope.reraId,
      detail: `${result.changesCount ?? 0} change(s)`,
      syncedAt: new Date().toISOString(),
    },
  })
  return { ok: true, result }
}

async function importHousieyCapture(capture) {
  const res = await postToPropcinity({
    endpoint: '/api/admin/projects/import-housiey',
    payload: capture,
    preferredAdminPrefix: '/projects',
    relayType: 'PROPCINITY_RELAY_POST',
    notifyType: 'PROPCINITY_HOUSIEY_NOTIFY_IMPORTED',
  })
  if (!res.ok) return res

  const body = res.data || res
  const editUrl = body.editUrl && res.origin ? `${res.origin}${body.editUrl}` : body.editUrl || ''
  await chrome.storage.local.set({
    lastSync: {
      kind: 'housiey',
      label: body.name || 'Imported Project',
      detail: `${body.summary?.unitConfigsCount ?? 0} unit(s)`,
      syncedAt: new Date().toISOString(),
    },
  })

  return {
    ok: true,
    id: body.id,
    slug: body.slug,
    name: body.name,
    editUrl,
    summary: body.summary,
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false

  if (msg.type === 'PROPCINITY_REGISTER_ADMIN_ORIGIN') {
    const origin = normalizeOrigin(msg.origin || sender.tab?.url || '')
    if (origin) {
      chrome.storage.local.set({ propcinityOrigin: origin }).then(() => {
        sendResponse({ ok: true, origin })
      })
      return true
    }
    sendResponse({ ok: false })
    return false
  }

  if (msg.type === 'PROPCINITY_OPEN_MAHARERA_CAPTURE') {
    const reraId = String(msg.reraId || '').trim().toUpperCase()
    const officialUrl = String(msg.officialUrl || '').trim()
    let targetUrl = SEARCH_URL
    if (
      officialUrl &&
      /^https?:\/\/[^/]*(?:maharashtra\.gov\.in|mahaonline\.gov\.in)\//i.test(officialUrl) &&
      /\/public\/project\/view\/\d+|ProjectSummaryView/i.test(officialUrl)
    ) {
      targetUrl = officialUrl
    }

    chrome.storage.local
      .set({
        pendingCapture: {
          reraId,
          createdAt: Date.now(),
        },
      })
      .then(() => chrome.tabs.create({ url: targetUrl, active: true }))
      .then((tab) => {
        sendResponse({ ok: true, tabId: tab.id, targetUrl })
      })
      .catch((err) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to open MahaRERA tab.',
        })
      })
    return true
  }

  if (msg.type === 'PROPCINITY_OPEN_HOUSIEY') {
    const rawUrl = String(msg.url || '').trim()
    let targetUrl = HOUSIEY_URL
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl)
        if (parsed.hostname.endsWith('housiey.com')) targetUrl = parsed.toString()
      } catch {
        // Use default Housiey projects URL
      }
    }
    chrome.tabs
      .create({ url: targetUrl, active: true })
      .then((tab) => sendResponse({ ok: true, tabId: tab.id, targetUrl }))
      .catch((err) =>
        sendResponse({ ok: false, error: err instanceof Error ? err.message : 'Failed to open Housiey.' }),
      )
    return true
  }

  if (msg.type === 'PROPCINITY_GET_PENDING_CAPTURE') {
    chrome.storage.local.get(['pendingCapture', 'propcinityOrigin']).then((data) => {
      const pending = data.pendingCapture
      const fresh = pending && Date.now() - pending.createdAt < 20 * 60 * 1000 ? pending : null
      sendResponse({
        pending: fresh,
        propcinityOrigin: data.propcinityOrigin || '',
      })
    })
    return true
  }

  if (msg.type === 'PROPCINITY_SUBMIT_CAPTURE') {
    ingestReraEnvelope(msg.envelope).then((result) => sendResponse(result))
    return true
  }

  if (msg.type === 'PROPCINITY_SUBMIT_HOUSIEY') {
    importHousieyCapture(msg.capture).then((result) => sendResponse(result))
    return true
  }

  return false
})
