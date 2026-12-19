/* global chrome */

(() => {
  const EXT_VERSION = '1.1.0'

  chrome.runtime.sendMessage({
    type: 'PROPCINITY_REGISTER_ADMIN_ORIGIN',
    origin: window.location.origin,
  })

  function announceReady() {
    window.postMessage(
      {
        type: 'PROPCINITY_RERA_EXT_READY',
        version: EXT_VERSION,
      },
      window.location.origin,
    )
  }

  announceReady()

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return
    const msg = event.data
    if (!msg || typeof msg !== 'object') return

    if (msg.type === 'PROPCINITY_RERA_EXT_PING') {
      announceReady()
      return
    }

    if (msg.type === 'PROPCINITY_RERA_OPEN_CAPTURE') {
      chrome.runtime.sendMessage(
        {
          type: 'PROPCINITY_OPEN_MAHARERA_CAPTURE',
          reraId: msg.reraId || '',
          officialUrl: msg.officialUrl || '',
        },
        (res) => {
          window.postMessage(
            {
              type: 'PROPCINITY_RERA_CAPTURE_OPENED',
              requestId: msg.requestId,
              ok: Boolean(res?.ok),
              error: res?.error || null,
            },
            window.location.origin,
          )
        },
      )
      return
    }

    if (msg.type === 'PROPCINITY_HOUSIEY_OPEN') {
      chrome.runtime.sendMessage(
        {
          type: 'PROPCINITY_OPEN_HOUSIEY',
          url: msg.url || '',
        },
        (res) => {
          window.postMessage(
            {
              type: 'PROPCINITY_HOUSIEY_OPENED',
              ok: Boolean(res?.ok),
              error: res?.error || null,
            },
            window.location.origin,
          )
        },
      )
    }
  })

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return false

    if (msg.type === 'PROPCINITY_RELAY_POST') {
      const endpoint = String(msg.endpoint || '')
      if (!endpoint.startsWith('/api/admin/')) {
        sendResponse({ ok: false, error: 'Blocked non-admin relay endpoint.' })
        return false
      }

      fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(msg.payload),
      })
        .then(async (res) => {
          const body = await res.json().catch(() => ({}))
          if (!res.ok) {
            sendResponse({
              ok: false,
              error: body.error || `Request rejected (HTTP ${res.status})`,
            })
            return
          }

          if (endpoint.includes('/api/admin/rera/ingest')) {
            window.postMessage(
              { type: 'PROPCINITY_RERA_SYNCED', result: body.result },
              window.location.origin,
            )
          } else if (endpoint.includes('/api/admin/projects/import-housiey')) {
            window.postMessage(
              { type: 'PROPCINITY_HOUSIEY_IMPORTED', data: body },
              window.location.origin,
            )
          }

          sendResponse({ ok: true, data: body })
        })
        .catch((err) => {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : 'Network error during relay.',
          })
        })
      return true
    }

    if (msg.type === 'PROPCINITY_RERA_NOTIFY_SYNCED') {
      window.postMessage(
        { type: 'PROPCINITY_RERA_SYNCED', result: msg.data?.result ?? msg.result },
        window.location.origin,
      )
      sendResponse({ ok: true })
      return false
    }

    if (msg.type === 'PROPCINITY_HOUSIEY_NOTIFY_IMPORTED') {
      window.postMessage(
        { type: 'PROPCINITY_HOUSIEY_IMPORTED', data: msg.data },
        window.location.origin,
      )
      sendResponse({ ok: true })
      return false
    }

    return false
  })
})()
