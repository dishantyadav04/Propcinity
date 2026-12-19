/* global chrome */

(() => {
  const EXT_VERSION = '1.0.0'

  // Register this Propcinity admin origin with the extension background worker.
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

  // Listen for requests from the Propcinity /admin/rera React UI.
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
    }
  })

  // Handle same-origin ingest relay from background.js so logged-in admin cookies work seamlessly.
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return false

    if (msg.type === 'PROPCINITY_RERA_INGEST_RELAY') {
      fetch('/api/admin/rera/ingest', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(msg.envelope),
      })
        .then(async (res) => {
          const body = await res.json().catch(() => ({}))
          if (!res.ok) {
            sendResponse({
              ok: false,
              error: body.error || `Ingest rejected (HTTP ${res.status})`,
            })
            return
          }
          window.postMessage(
            {
              type: 'PROPCINITY_RERA_SYNCED',
              result: body.result,
            },
            window.location.origin,
          )
          sendResponse({ ok: true, result: body.result })
        })
        .catch((err) => {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : 'Network error during ingest.',
          })
        })
      return true
    }

    if (msg.type === 'PROPCINITY_RERA_NOTIFY_SYNCED') {
      window.postMessage(
        {
          type: 'PROPCINITY_RERA_SYNCED',
          result: msg.result,
        },
        window.location.origin,
      )
      sendResponse({ ok: true })
      return false
    }

    return false
  })
})()
