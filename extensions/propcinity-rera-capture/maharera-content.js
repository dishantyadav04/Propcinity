/* global chrome */

(() => {
  const RERA_ID_RE = /\b(P\d{11}|P[RCMP]\d{13})\b/i
  const VIEW_ID_RE = /\/public\/project\/view\/(\d+)/i
  const VIEW_URL_RE = /\/public\/project\/view\/\d+|ProjectSummaryView/i

  const TAB_SELECTORS = [
    "[role='tab']",
    '.mdc-tab',
    '.mat-mdc-tab',
    'mat-tab-label',
    '.mat-tab-label',
    '.nav-tabs .nav-link',
    '.nav-tabs a',
    '.nav-tabs button',
    '.nav-pills .nav-link',
    '.nav-pills a',
    '.nav-pills button',
    "[data-bs-toggle='tab']",
    "[data-toggle='tab']",
    '.p-tabview-nav-link',
    '.mat-step-header',
  ]

  const ACCORDION_SELECTORS = [
    '.mat-expansion-panel-header',
    '.accordion-button',
    "[data-bs-toggle='collapse']",
    "[data-toggle='collapse']",
    '.p-accordion-header-link',
    'details:not([open]) > summary',
  ]

  const UNSAFE_LABEL_RE =
    /withdraw|delete|remove|cancel|submit|pay\b|logout|log out|sign out|reset|login|sign in|register|home\b|back\b|search\b|print\b|download\b|export\b|english|marathi|skip to|captcha/i

  const capturedPayload = {}
  const capturedKeys = new Set()
  let pendingReraHint = ''
  let targetOriginLabel = ''

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

  function cleanText(val) {
    return String(val || '')
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  // Receive passive XHR/fetch payloads from page-interceptor.js
  window.addEventListener('message', (event) => {
    if (event.source !== window) return
    const msg = event.data
    if (!msg || msg.type !== 'PROPCINITY_RERA_XHR' || !msg.key) return

    let storeKey = msg.key
    if (storeKey in capturedPayload && capturedPayload[storeKey] !== msg.data) {
      let i = 2
      while (`${msg.key}_${i}` in capturedPayload) i += 1
      storeKey = `${msg.key}_${i}`
    }
    capturedPayload[storeKey] = msg.data
    capturedKeys.add(storeKey)
    updateWidgetStatus()
  })

  function detectReraId(fallbackHint) {
    const bodyText = document.body?.innerText || ''
    const m = bodyText.match(RERA_ID_RE)
    if (m?.[1]) return m[1].toUpperCase()
    const urlMatch = window.location.href.match(RERA_ID_RE)
    if (urlMatch?.[1]) return urlMatch[1].toUpperCase()
    const payloadStr = JSON.stringify(capturedPayload)
    const pMatch = payloadStr.match(RERA_ID_RE)
    if (pMatch?.[1]) return pMatch[1].toUpperCase()
    if (fallbackHint && RERA_ID_RE.test(fallbackHint)) {
      return fallbackHint.trim().toUpperCase()
    }
    return ''
  }

  function extractDomForTab(tabLabel) {
    const fields = []
    const tables = []
    const links = []
    const textLines = []

    const isVisible = (el) => {
      if (!el || !(el instanceof HTMLElement)) return false
      const style = window.getComputedStyle(el)
      if (style.display === 'none' || style.visibility === 'hidden') return false
      return el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0
    }

    const nearestSection = (el) => {
      let node = el
      for (let i = 0; i < 6 && node; i += 1) {
        const heading = node.querySelector?.('h1, h2, h3, h4, h5, .card-header, .panel-title, legend')
        if (heading && heading !== el) {
          const t = cleanText(heading.textContent)
          if (t && t.length < 120) return t
        }
        node = node.parentElement
      }
      return tabLabel
    }

    // Extract tables
    for (const table of document.querySelectorAll('table')) {
      if (!isVisible(table) || table.closest('#propcinity-rera-widget')) continue
      const headerCells = Array.from(table.querySelectorAll('thead th, thead td'))
      let headers = headerCells.map((c) => cleanText(c.textContent)).filter(Boolean)
      const bodyRows = Array.from(table.querySelectorAll('tbody tr, tr'))
      const rows = []
      for (const tr of bodyRows) {
        const ths = Array.from(tr.querySelectorAll('th'))
        const tds = Array.from(tr.querySelectorAll('td'))
        if (headers.length === 0 && ths.length > 0 && tds.length === 0) {
          headers = ths.map((c) => cleanText(c.textContent))
          continue
        }
        if (tds.length === 0) continue
        const rowVals = tds.map((c) => cleanText(c.textContent))
        if (rowVals.some(Boolean)) rows.push(rowVals)
      }
      if (rows.length > 0) {
        tables.push({ tab: tabLabel, section: nearestSection(table), headers, rows })
      }
    }

    // Extract form-like label/value pairs
    for (const labelEl of document.querySelectorAll('label, dt, th, .field-label')) {
      if (!isVisible(labelEl) || labelEl.closest('#propcinity-rera-widget')) continue
      const labelText = cleanText(labelEl.textContent)
      if (!labelText || labelText.length > 100) continue
      let valueText = ''
      const forId = labelEl.getAttribute('for')
      if (forId) {
        const ctrl = document.getElementById(forId)
        if (ctrl instanceof HTMLInputElement || ctrl instanceof HTMLTextAreaElement || ctrl instanceof HTMLSelectElement) {
          valueText = cleanText(ctrl.value)
        } else if (ctrl) {
          valueText = cleanText(ctrl.textContent)
        }
      }
      if (!valueText && labelEl.nextElementSibling) {
        const sib = labelEl.nextElementSibling
        if (sib instanceof HTMLInputElement || sib instanceof HTMLTextAreaElement) {
          valueText = cleanText(sib.value)
        } else {
          valueText = cleanText(sib.textContent)
        }
      }
      if (valueText && valueText !== labelText && valueText.length < 400) {
        fields.push({ tab: tabLabel, section: nearestSection(labelEl), label: labelText, value: valueText })
      }
    }

    // Extract document / portal links
    for (const a of document.querySelectorAll('a[href]')) {
      if (!isVisible(a) || a.closest('#propcinity-rera-widget')) continue
      const text = cleanText(a.textContent)
      const href = a.getAttribute('href') || ''
      if (text && href && !href.startsWith('javascript:')) {
        links.push({ tab: tabLabel, section: nearestSection(a), text, href })
      }
    }

    // Extract visible lines for fallback regex matching
    const rawLines = (document.body?.innerText || '')
      .split(/\r?\n/)
      .map(cleanText)
      .filter((l) => l.length > 1 && l.length < 240)
    textLines.push(...rawLines.slice(0, 600))

    return { fields, tables, links, textLines }
  }

  function mergeSnapshot(target, snap, tabLabel) {
    if (!target.tabsVisited.includes(tabLabel)) target.tabsVisited.push(tabLabel)

    const seenFields = new Set(target.fields.map((f) => `${f.tab}|${f.label}|${f.value}`))
    for (const f of snap.fields) {
      const k = `${f.tab}|${f.label}|${f.value}`
      if (!seenFields.has(k)) {
        seenFields.add(k)
        target.fields.push(f)
      }
    }

    const seenTables = new Set(target.tables.map((t) => `${t.headers.join('|')}|${t.rows.length}|${t.rows[0]?.join('|') || ''}`))
    for (const t of snap.tables) {
      const k = `${t.headers.join('|')}|${t.rows.length}|${t.rows[0]?.join('|') || ''}`
      if (!seenTables.has(k)) {
        seenTables.add(k)
        target.tables.push(t)
      }
    }

    const seenLinks = new Set(target.links.map((l) => `${l.text}|${l.href}`))
    for (const l of snap.links) {
      const k = `${l.text}|${l.href}`
      if (!seenLinks.has(k)) {
        seenLinks.add(k)
        target.links.push(l)
      }
    }

    const seenLines = new Set(target.textLines)
    for (const line of snap.textLines) {
      if (!seenLines.has(line) && target.textLines.length < 2500) {
        seenLines.add(line)
        target.textLines.push(line)
      }
    }
  }

  async function expandSafeAccordions() {
    const nodes = document.querySelectorAll(ACCORDION_SELECTORS.join(','))
    let clicked = 0
    for (const el of nodes) {
      if (clicked >= 25) break
      if (!(el instanceof HTMLElement) || el.closest('#propcinity-rera-widget')) continue
      const label = cleanText(el.textContent)
      if (!label || UNSAFE_LABEL_RE.test(label)) continue
      const expanded = el.getAttribute('aria-expanded')
      if (expanded === 'true') continue
      try {
        el.click()
        clicked += 1
        await sleep(140)
      } catch {
        // Ignore click failures
      }
    }
  }

  async function walkTabsAndCapture(setStatus) {
    const domSnapshot = {
      capturedAt: new Date().toISOString(),
      url: window.location.href,
      title: document.title || '',
      tabsVisited: [],
      fields: [],
      tables: [],
      links: [],
      textLines: [],
    }

    setStatus('Expanding sections on current tab...')
    await expandSafeAccordions()
    mergeSnapshot(domSnapshot, extractDomForTab('Initial View'), 'Initial View')

    const tabElements = Array.from(document.querySelectorAll(TAB_SELECTORS.join(','))).filter(
      (el) => {
        if (!(el instanceof HTMLElement) || el.closest('#propcinity-rera-widget')) return false
        const rect = el.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return false
        const label = cleanText(el.textContent)
        if (!label || label.length > 80 || UNSAFE_LABEL_RE.test(label)) return false
        return true
      },
    )

    const seenLabels = new Set()
    for (let i = 0; i < tabElements.length && i < 20; i += 1) {
      const el = tabElements[i]
      const label = cleanText(el.textContent)
      if (seenLabels.has(label)) continue
      seenLabels.add(label)

      setStatus(`Reading tab ${i + 1}/${tabElements.length}: ${label}...`)
      try {
        el.click()
        await sleep(450)
        await expandSafeAccordions()
        await sleep(250)
        mergeSnapshot(domSnapshot, extractDomForTab(label), label)
      } catch {
        // Skip inaccessible tab
      }
    }

    const reraId = detectReraId(pendingReraHint)
    if (!reraId) {
      throw new Error(
        'Could not detect a MahaRERA ID on this page. Open the project View Details page first.',
      )
    }

    const viewMatch = window.location.href.match(VIEW_ID_RE)
    const viewId = viewMatch ? Number(viewMatch[1]) : null

    const rawPayload = {
      ...capturedPayload,
      __domSnapshot: domSnapshot,
    }

    return {
      reraId,
      capturedAt: new Date().toISOString(),
      source: 'manual-capture',
      mahareraViewId: viewId,
      officialUrl: VIEW_URL_RE.test(window.location.href) ? window.location.href : undefined,
      notes: `Captured via Propcinity Chrome Extension. API responses: ${capturedKeys.size}. Tabs walked: ${domSnapshot.tabsVisited.length}. Fields: ${domSnapshot.fields.length}, Tables: ${domSnapshot.tables.length}.`,
      rawPayload,
    }
  }

  // Pre-fill the MahaRERA search input with the pending RERA ID (never submits or solves CAPTCHA).
  function prefillSearchInput(reraId) {
    if (!reraId || VIEW_URL_RE.test(window.location.href)) return
    const input =
      document.querySelector('input[name="project_name"]') ||
      document.querySelector('input[placeholder*="Project" i]') ||
      document.querySelector('input[placeholder*="Registration" i]')
    if (input instanceof HTMLInputElement && !input.value) {
      input.value = reraId
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
    }
  }

  // Floating Propcinity Admin Sync Widget
  let statusEl = null
  let metaEl = null
  let syncBtn = null

  function updateWidgetStatus(customText, tone) {
    if (metaEl) {
      const detected = detectReraId(pendingReraHint)
      metaEl.textContent = detected
        ? `ID: ${detected} · ${capturedKeys.size} API response(s) captured`
        : pendingReraHint
          ? `Ready for ${pendingReraHint} — solve CAPTCHA & open View Details`
          : `Open a project View Details page · ${capturedKeys.size} API response(s)`
    }
    if (statusEl && customText !== undefined) {
      statusEl.textContent = customText
      statusEl.style.color =
        tone === 'error' ? '#b91c1c' : tone === 'success' ? '#047857' : '#475569'
    }
  }

  function mountWidget() {
    if (document.getElementById('propcinity-rera-widget')) return
    const root = document.createElement('div')
    root.id = 'propcinity-rera-widget'
    Object.assign(root.style, {
      position: 'fixed',
      right: '16px',
      bottom: '16px',
      zIndex: '2147483647',
      width: '320px',
      background: '#ffffff',
      border: '1px solid #cbd5e1',
      borderRadius: '14px',
      boxShadow: '0 12px 32px rgba(15, 23, 42, 0.18)',
      padding: '12px 14px',
      fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif',
      color: '#0f172a',
      fontSize: '12px',
    })

    const header = document.createElement('div')
    Object.assign(header.style, {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '8px',
      marginBottom: '6px',
    })

    const title = document.createElement('strong')
    title.textContent = 'Propcinity RERA Sync'
    title.style.fontSize = '13px'

    const closeBtn = document.createElement('button')
    closeBtn.type = 'button'
    closeBtn.textContent = '×'
    Object.assign(closeBtn.style, {
      border: 'none',
      background: 'transparent',
      cursor: 'pointer',
      fontSize: '16px',
      color: '#64748b',
      padding: '0 4px',
    })
    closeBtn.onclick = () => root.remove()

    header.append(title, closeBtn)

    metaEl = document.createElement('div')
    metaEl.style.fontSize = '11px'
    metaEl.style.color = '#64748b'
    metaEl.style.marginBottom = '8px'

    statusEl = document.createElement('div')
    statusEl.style.fontSize = '11px'
    statusEl.style.marginBottom = '8px'
    statusEl.style.minHeight = '15px'
    statusEl.textContent = targetOriginLabel
      ? `Target: ${targetOriginLabel}`
      : 'Open admin.propcinity.in/rera once to link target URL.'

    syncBtn = document.createElement('button')
    syncBtn.type = 'button'
    syncBtn.textContent = 'Walk Tabs & Sync to Propcinity'
    Object.assign(syncBtn.style, {
      width: '100%',
      padding: '8px 12px',
      borderRadius: '8px',
      border: 'none',
      background: '#0f172a',
      color: '#ffffff',
      fontWeight: '700',
      fontSize: '12px',
      cursor: 'pointer',
    })

    syncBtn.onclick = async () => {
      syncBtn.disabled = true
      syncBtn.style.opacity = '0.65'
      try {
        const envelope = await walkTabsAndCapture((msg) => updateWidgetStatus(msg))
        updateWidgetStatus(`Uploading ${envelope.reraId} to Propcinity...`)
        const res = await chrome.runtime.sendMessage({
          type: 'PROPCINITY_SUBMIT_CAPTURE',
          envelope,
        })
        if (!res?.ok) {
          updateWidgetStatus(res?.error || 'Sync failed.', 'error')
        } else {
          const changes = res.result?.changesCount ?? 0
          updateWidgetStatus(
            `Synced ${res.result?.reraId || envelope.reraId} (${changes} change${changes === 1 ? '' : 's'})!`,
            'success',
          )
        }
      } catch (err) {
        updateWidgetStatus(err instanceof Error ? err.message : 'Capture failed.', 'error')
      } finally {
        syncBtn.disabled = false
        syncBtn.style.opacity = '1'
      }
    }

    root.append(header, metaEl, statusEl, syncBtn)
    document.body.appendChild(root)
    updateWidgetStatus()
  }

  chrome.runtime.sendMessage({ type: 'PROPCINITY_GET_PENDING_CAPTURE' }, (res) => {
    if (chrome.runtime.lastError) return
    pendingReraHint = res?.pending?.reraId || ''
    targetOriginLabel = res?.propcinityOrigin || ''
    prefillSearchInput(pendingReraHint)
    mountWidget()
  })
})()
