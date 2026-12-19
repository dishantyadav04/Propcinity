(() => {
  if (window.__PROPCINITY_HOUSIEY_INTERCEPTOR_INSTALLED__) return
  window.__PROPCINITY_HOUSIEY_INTERCEPTOR_INSTALLED__ = true

  const IGNORED_RE = /\.(?:js|css|png|jpg|jpeg|webp|svg|woff2?|ico|map)(?:\?|$)|analytics|google|facebook|doubleclick|clarity|hotjar|gtm|sentry/i

  function extractKey(urlStr) {
    try {
      const u = new URL(urlStr, window.location.origin)
      if (!u.hostname.endsWith('housiey.com')) return null
      if (IGNORED_RE.test(u.href)) return null
      const parts = u.pathname.split('/').filter(Boolean)
      if (parts.length === 0) return null
      return parts.slice(-2).join('_').slice(0, 64)
    } catch {
      return null
    }
  }

  function emit(urlStr, text) {
    if (!text) return
    const key = extractKey(urlStr)
    if (!key) return
    const trimmed = text.trim()
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return
    try {
      const data = JSON.parse(trimmed)
      window.postMessage(
        {
          type: 'PROPCINITY_HOUSIEY_XHR',
          key,
          url: urlStr,
          data,
        },
        '*',
      )
    } catch {
      // Ignore non-JSON payloads
    }
  }

  const origFetch = window.fetch
  if (typeof origFetch === 'function') {
    window.fetch = async function (...args) {
      const res = await origFetch.apply(this, args)
      try {
        const reqUrl = typeof args[0] === 'string' ? args[0] : args[0]?.url || ''
        if (extractKey(reqUrl)) {
          res
            .clone()
            .text()
            .then((text) => emit(reqUrl, text))
            .catch(() => {})
        }
      } catch {
        // Never interfere with site fetch
      }
      return res
    }
  }

  const origOpen = XMLHttpRequest.prototype.open
  const origSend = XMLHttpRequest.prototype.send
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__propcinityHousieyUrl = typeof url === 'string' ? url : String(url || '')
    return origOpen.call(this, method, url, ...rest)
  }
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener('load', function () {
      try {
        const url = this.__propcinityHousieyUrl || this.responseURL || ''
        if (!extractKey(url)) return
        if (this.responseType === '' || this.responseType === 'text') {
          emit(url, this.responseText)
        }
      } catch {
        // Ignore read errors
      }
    })
    return origSend.apply(this, args)
  }
})()
