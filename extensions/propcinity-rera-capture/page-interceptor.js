(() => {
  if (window.__PROPCINITY_RERA_INTERCEPTOR_INSTALLED__) return
  window.__PROPCINITY_RERA_INTERCEPTOR_INSTALLED__ = true

  const PORTAL_HOST_RE = /(?:maharera|maharerait|mahaonline|maharashtra\.gov\.in)/i
  const IGNORED_PATH_RE =
    /\/(?:assets|i18n|locales|static|fonts|images|favicon|captcha|authenticatePublic|getLoggedInUserDetails|getBankList|getGlobalParamByparamType|getDocumentType)\b/i

  function looksEncrypted(json) {
    if (!json || typeof json !== 'object' || Array.isArray(json)) return false
    const keys = Object.keys(json)
    if (keys.length === 1 && typeof json[keys[0]] === 'string' && json[keys[0]].length > 60) {
      return /^[A-Za-z0-9+/=_-]+$/.test(json[keys[0]].slice(0, 60))
    }
    return false
  }

  function extractKey(urlStr) {
    try {
      const u = new URL(urlStr, window.location.origin)
      if (!PORTAL_HOST_RE.test(u.hostname)) return null
      if (IGNORED_PATH_RE.test(u.pathname)) return null
      const segments = u.pathname.split('/').filter(Boolean)
      for (let i = segments.length - 1; i >= 0; i -= 1) {
        const seg = segments[i]
        if (!/^\d+$/.test(seg) && seg.length > 2) {
          return seg
        }
      }
      return null
    } catch {
      return null
    }
  }

  function emitPayload(urlStr, text) {
    if (!text) return
    const key = extractKey(urlStr)
    if (!key) return
    const trimmed = text.trim()
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return
    try {
      const json = JSON.parse(trimmed)
      if (looksEncrypted(json)) return
      window.postMessage(
        {
          type: 'PROPCINITY_RERA_XHR',
          key,
          url: urlStr,
          data: json,
        },
        '*',
      )
    } catch {
      // Non-JSON response
    }
  }

  // Passive read-only observer on window.fetch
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
            .then((text) => emitPayload(reqUrl, text))
            .catch(() => {})
        }
      } catch {
        // Never break portal fetch calls
      }
      return res
    }
  }

  // Passive read-only observer on XMLHttpRequest
  const origOpen = XMLHttpRequest.prototype.open
  const origSend = XMLHttpRequest.prototype.send
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__propcinityUrl = typeof url === 'string' ? url : String(url || '')
    return origOpen.call(this, method, url, ...rest)
  }
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener('load', function () {
      try {
        const url = this.__propcinityUrl || this.responseURL || ''
        if (!extractKey(url)) return
        if (this.responseType === '' || this.responseType === 'text') {
          emitPayload(url, this.responseText)
        }
      } catch {
        // Ignore read errors
      }
    })
    return origSend.apply(this, args)
  }
})()
