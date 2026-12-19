/* global chrome */

const SEARCH_URL = 'https://www.maharera.maharashtra.gov.in/projects-search-result'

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

async function findAdminReraTab(origin) {
  const tabs = await chrome.tabs.query({})
  return (
    tabs.find((t) => {
      if (!t.url) return false
      try {
        const u = new URL(t.url)
        if (origin && u.origin !== origin) return false
        return u.pathname.startsWith('/admin/rera')
      } catch {
        return false
      }
    }) || null
  )
}

async function ingestEnvelope(envelope) {
  const { propcinityOrigin, ingestToken } = await getConfig()
  const adminTab = await findAdminReraTab(propcinityOrigin)

  // Prefer same-origin relay through the open /admin/rera tab so SameSite cookies work with zero extra config.
  if (adminTab?.id) {
    try {
      const relayRes = await chrome.tabs.sendMessage(adminTab.id, {
        type: 'PROPCINITY_RERA_INGEST_RELAY',
        envelope,
      })
      if (relayRes && relayRes.ok) {
        await chrome.storage.local.set({
          lastSync: {
            reraId: relayRes.result?.reraId || envelope.reraId,
            projectName: relayRes.result?.projectName || envelope.reraId,
            changesCount: relayRes.result?.changesCount ?? 0,
            syncedAt: new Date().toISOString(),
          },
        })
        return relayRes
      }
      if (relayRes && relayRes.error) {
        return relayRes
      }
    } catch {
      // Fall through to direct fetch below if the admin tab wasn't reachable.
    }
  }

  if (!propcinityOrigin) {
    return {
      ok: false,
      error:
        'Open your Propcinity /admin/rera page once (or set the Admin URL in the extension popup) so the extension knows where to sync.',
    }
  }

  const headers = { 'Content-Type': 'application/json' }
  if (ingestToken) {
    headers.Authorization = `Bearer ${ingestToken}`
  }

  try {
    const res = await fetch(`${propcinityOrigin}/api/admin/rera/ingest`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(envelope),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      return {
        ok: false,
        error:
          res.status === 401
            ? 'Not authenticated. Keep your Propcinity /admin/rera tab signed in, or add RERA_INGEST_TOKEN in the extension popup.'
            : body.error || `Server rejected capture (HTTP ${res.status}).`,
      }
    }

    const result = body.result || { reraId: envelope.reraId, changesCount: 0 }
    await chrome.storage.local.set({
      lastSync: {
        reraId: result.reraId || envelope.reraId,
        projectName: result.projectName || envelope.reraId,
        changesCount: result.changesCount ?? 0,
        syncedAt: new Date().toISOString(),
      },
    })

    if (adminTab?.id) {
      chrome.tabs
        .sendMessage(adminTab.id, { type: 'PROPCINITY_RERA_NOTIFY_SYNCED', result })
        .catch(() => {})
    }

    return { ok: true, result }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error sending capture to Propcinity.',
    }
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
    ingestEnvelope(msg.envelope).then((result) => sendResponse(result))
    return true
  }

  return false
})
