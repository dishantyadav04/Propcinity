/* global chrome */

(() => {
  const RERA_ID_RE = /\b(P\d{11}|P[RCMP]\d{13})\b/gi
  const BHK_RE = /\b(\d+(?:\.\d+)?\s*(?:BHK|RK)|Studio|Duplex|Penthouse|Villa|Row\s*House)\b/i
  const PRICE_RE = /(?:₹|Rs\.?)\s*\d+(?:\.\d+)?\s*(?:Cr|Crore|Crores|L|Lac|Lacs|Lakh|Lakhs)\b(?:\s*(?:\+|onwards|\*))?|\b\d+(?:\.\d+)?\s*(?:Cr|Crore|Crores|L|Lac|Lacs|Lakh|Lakhs)\b(?:\s*(?:\+|onwards|\*))?/i
  const AREA_RE = /\b(\d{3,5}(?:,\d{3})?(?:\.\d+)?)\s*(?:sq\.?\s*ft\.?|sqft|sft|sq\.?\s*m\.?|sqm)\b/i

  const UNSAFE_BTN_RE =
    /enquir|contact|call|whatsapp|book|schedule|visit|brochure|download|login|sign\s*in|sign\s*up|register|submit|unlock|callback|offer|emi|loan|chat|share|compare|save|favorite|shortlist|view\s*number/i

  const SAFE_TAB_RE =
    /^\s*(?:all|\d+(?:\.\d+)?\s*bhk|floor\s*plan|unit\s*plan|master\s*plan|site\s*plan|layout|pricing|price|config|amenit|overview|gallery|photos|location|nearby|rera|spec|detail)/i

  const apiPayloads = {}
  let targetOriginLabel = ''

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

  function cleanText(val) {
    return String(val || '')
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return
    const msg = event.data
    if (!msg || msg.type !== 'PROPCINITY_HOUSIEY_XHR' || !msg.key) return
    apiPayloads[msg.key] = msg.data
    updatePreview()
  })

  function resolveImgUrl(img) {
    if (!img) return ''
    const candidates = [
      img.getAttribute('data-src'),
      img.getAttribute('data-original'),
      img.getAttribute('data-lazy-src'),
      img.currentSrc,
      img.getAttribute('src'),
    ]
    for (const raw of candidates) {
      if (!raw || raw.startsWith('data:') || raw.startsWith('blob:')) continue
      try {
        const u = new URL(raw, window.location.origin)
        if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString()
      } catch {
        // Ignore invalid URL
      }
    }
    return ''
  }

  function isReasonablePhoto(img, url) {
    if (!url) return false
    if (/\.(svg|ico)(\?|$)/i.test(url)) return false
    if (/logo|icon|avatar|whatsapp|facebook|instagram|twitter|youtube|sprite|badge|favicon|placeholder/i.test(url)) {
      return false
    }
    const w = img.naturalWidth || img.width || img.getBoundingClientRect().width
    const h = img.naturalHeight || img.height || img.getBoundingClientRect().height
    if (w > 0 && h > 0 && (w < 120 || h < 90)) return false
    return true
  }

  function nearestSectionText(el) {
    let node = el
    for (let i = 0; i < 6 && node; i += 1) {
      const heading = node.querySelector?.('h1, h2, h3, h4, [class*="title"], [class*="heading"]')
      if (heading && heading !== el) {
        const t = cleanText(heading.textContent)
        if (t && t.length < 120) return t
      }
      node = node.parentElement
    }
    return ''
  }

  function readNextData() {
    try {
      const el = document.getElementById('__NEXT_DATA__')
      if (el?.textContent) return JSON.parse(el.textContent)
    } catch {
      // Not a Next.js page or invalid JSON
    }
    return undefined
  }

  function readJsonLd() {
    const out = []
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const parsed = JSON.parse(script.textContent || '')
        out.push(parsed)
      } catch {
        // Ignore malformed JSON-LD
      }
    }
    return out
  }

  function extractDomData(activeBhkHint = '') {
    const bodyText = document.body?.innerText || ''
    const textLines = bodyText
      .split(/\r?\n/)
      .map(cleanText)
      .filter((l) => l.length > 1 && l.length < 260)

    const h1 = document.querySelector('h1')
    const name = cleanText(h1?.textContent || document.title)

    // Builder name ("By <Builder>" near h1 or labeled Developer/Builder)
    let builderName = ''
    const byMatch = bodyText.match(/\bBy\s+([A-Z][A-Za-z0-9\s&.'-]{2,60}?)(?:\n|\||,|in\s)/)
    if (byMatch?.[1]) builderName = cleanText(byMatch[1])
    if (!builderName) {
      for (const line of textLines.slice(0, 60)) {
        const m = line.match(/^(?:Builder|Developer)\s*[:\-–]\s*(.+)$/i)
        if (m?.[1]) {
          builderName = cleanText(m[1])
          break
        }
      }
    }

    // Location & City from breadcrumbs or subtitle near H1
    let location = ''
    let city = 'Pune'
    const cityMatch = bodyText.match(/\b(Pune|Mumbai|Navi Mumbai|Thane|Bengaluru|Bangalore|Hyderabad|Noida|Gurgaon|Gurugram|Nashik|Nagpur)\b/i)
    if (cityMatch?.[1]) {
      city = cityMatch[1].replace(/bangalore/i, 'Bengaluru')
    }

    const breadcrumbLinks = Array.from(
      document.querySelectorAll('nav[aria-label*="breadcrumb" i] a, .breadcrumb a, [class*="breadcrumb"] a'),
    )
      .map((a) => cleanText(a.textContent))
      .filter((t) => t && !/home|projects|india/i.test(t))
    if (breadcrumbLinks.length >= 2) {
      location = breadcrumbLinks[breadcrumbLinks.length - 1]
    }
    if (!location && h1?.parentElement) {
      const nearText = cleanText(h1.parentElement.textContent)
      const locMatch = nearText.match(/\b(?:in|at)\s+([A-Za-z0-9\s'-]{2,45}?)(?:,\s*(?:Pune|Mumbai|Thane|Navi Mumbai|Bengaluru|Hyderabad)|$)/i)
      if (locMatch?.[1]) location = cleanText(locMatch[1])
    }

    // Description: find substantial paragraph under Overview / About section
    let description = ''
    for (const p of document.querySelectorAll('p')) {
      if (p.closest('#propcinity-housiey-widget, header, footer, nav')) continue
      const t = cleanText(p.textContent)
      if (t.length >= 80 && t.length <= 1500 && !/cookie|privacy|copyright|disclaimer/i.test(t)) {
        const sec = nearestSectionText(p)
        if (/about|overview|description|highlight|project/i.test(sec) || !description) {
          description = t
          if (/about|overview/i.test(sec)) break
        }
      }
    }

    // Specs from text lines
    let possessionDate = ''
    let constructionStatus = ''
    let landParcelAcres = ''
    let totalTowers = ''
    let floorsPerTower = ''

    for (let i = 0; i < textLines.length; i += 1) {
      const line = textLines[i]
      const next = textLines[i + 1] || ''
      const pair = `${line} ${next}`

      if (!possessionDate && /possession/i.test(line)) {
        const m = pair.match(/\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s,'-]*\d{2,4}|Q[1-4]\s*\d{4}|\d{2}[/-]\d{2}[/-]\d{4}|20[2-4]\d)\b/i)
        if (m?.[1]) possessionDate = m[1]
      }
      if (!constructionStatus && /(?:under construction|ready to move|new launch|pre[\s-]*launch)/i.test(line)) {
        const m = line.match(/(under construction|ready to move|new launch|pre[\s-]*launch)/i)
        if (m?.[1]) constructionStatus = m[1]
      }
      if (!landParcelAcres && /acres?/i.test(line)) {
        const m = line.match(/(\d+(?:\.\d+)?)\s*acres?/i)
        if (m?.[1]) landParcelAcres = m[1]
      }
      if (!totalTowers && /towers?|buildings?/i.test(line)) {
        const m = pair.match(/(\d{1,3})\s*(?:towers?|buildings?)/i) || (/(?:total\s*)?towers?$/i.test(line) ? next.match(/^(\d{1,3})\b/) : null)
        if (m?.[1]) totalTowers = m[1]
      }
      if (!floorsPerTower && /(?:floors?|storeys?|stories|B\+G\+|G\+)/i.test(line)) {
        const m = pair.match(/\b((?:\d*B\+)?(?:G|P\d*)\+\d{1,2}|\d{1,2}\s*(?:Floors?|Storeys?))\b/i)
        if (m?.[1]) floorsPerTower = m[1]
      }
    }

    // RERA IDs
    const reraIds = Array.from(new Set((bodyText.match(RERA_ID_RE) || []).map((s) => s.toUpperCase())))

    // Unit Configs from tables + cards + floor-plan containers
    const unitConfigs = []

    // 1) Table rows (Configuration | Carpet Area | Price)
    for (const table of document.querySelectorAll('table')) {
      if (table.closest('#propcinity-housiey-widget')) continue
      for (const tr of table.querySelectorAll('tbody tr, tr')) {
        const rowText = cleanText(tr.textContent)
        const bhk = rowText.match(BHK_RE)?.[1] || activeBhkHint
        const area = rowText.match(AREA_RE)?.[0]
        const price = rowText.match(PRICE_RE)?.[0]
        if (bhk && (area || price)) {
          const img = tr.querySelector('img')
          const fpUrl = img ? resolveImgUrl(img) : ''
          unitConfigs.push({
            type: bhk,
            area,
            price,
            floorPlan: fpUrl && isReasonablePhoto(img, fpUrl) ? fpUrl : undefined,
          })
        }
      }
    }

    // 2) Floor-plan / Configuration cards (also supports hidden price / "On Request" when BHK + Area exist)
    const cardCandidates = document.querySelectorAll(
      '[class*="floor" i], [class*="plan" i], [class*="config" i], [class*="price" i], [class*="unit" i], [class*="bhk" i], [class*="carpet" i], article, .card, li',
    )
    for (const card of cardCandidates) {
      if (card.closest('#propcinity-housiey-widget, header, footer, nav')) continue
      const text = cleanText(card.textContent)
      if (text.length < 10 || text.length > 520) continue
      const bhk = text.match(BHK_RE)?.[1] || activeBhkHint
      const area = text.match(AREA_RE)?.[0]
      const price = text.match(PRICE_RE)?.[0]
      if (bhk && area) {
        const img = card.querySelector('img')
        const fpUrl = img ? resolveImgUrl(img) : ''
        unitConfigs.push({
          type: bhk,
          area,
          price,
          floorPlan: fpUrl && isReasonablePhoto(img, fpUrl) ? fpUrl : undefined,
        })
      }
    }

    // Images: classify into Master Plan, Floor Plans, and Gallery
    const galleryImages = []
    const masterPlanImages = []
    const floorPlanImages = []

    for (const img of document.querySelectorAll('img')) {
      if (img.closest('#propcinity-housiey-widget, header, footer, nav')) continue
      const url = resolveImgUrl(img)
      if (!isReasonablePhoto(img, url)) continue

      const context = `${img.alt || ''} ${img.title || ''} ${url} ${nearestSectionText(img)}`.toLowerCase()
      if (/master\s*plan|site\s*plan|layout\s*plan|master-plan|site-plan/.test(context)) {
        masterPlanImages.push(url)
      } else if (/floor\s*plan|unit\s*plan|floor-plan|unit-plan|\d\s*bhk.*plan|plan.*\d\s*bhk/.test(context)) {
        floorPlanImages.push(url)
      } else {
        galleryImages.push(url)
      }
    }

    // Amenities
    const amenities = []
    const amenitySections = Array.from(document.querySelectorAll('section, div')).filter((el) => {
      if (el.closest('#propcinity-housiey-widget')) return false
      const cls = String(el.className || '').toLowerCase()
      const id = String(el.id || '').toLowerCase()
      return /amenit/.test(cls) || /amenit/.test(id)
    })
    for (const sec of amenitySections.slice(0, 6)) {
      for (const item of sec.querySelectorAll('li, span, p, h4, h5')) {
        const t = cleanText(item.textContent)
        if (t.length >= 3 && t.length <= 45 && !/amenit|view all|show more|show less/i.test(t)) {
          amenities.push(t)
        }
      }
    }

    // Bank approvals (detect well-known Indian home loan banks in bank/loan section)
    const knownBanks = [
      'HDFC Bank',
      'SBI',
      'ICICI Bank',
      'Axis Bank',
      'Kotak Mahindra Bank',
      'Bank of Baroda',
      'LIC Housing Finance',
      'Bajaj Housing Finance',
      'PNB Housing',
      'IDFC First Bank',
      'IndusInd Bank',
      'Canara Bank',
      'Union Bank',
    ]
    const bankApprovals = []
    if (/bank|home\s*loan|approved/i.test(bodyText)) {
      for (const bank of knownBanks) {
        const short = bank.replace(/\s*Bank$/i, '')
        if (new RegExp(`\\b${short.replace(/\s+/g, '\\s+')}\\b`, 'i').test(bodyText)) {
          bankApprovals.push(bank)
        }
      }
    }

    // Nearby landmarks (patterns like "Hinjewadi IT Park - 2.5 km" or "1.2 km | 5 mins")
    const nearbyLocations = []
    for (const line of textLines) {
      const m = line.match(/^([A-Za-z0-9\s&.'()-]{3,55}?)\s*[-–|:]\s*(\d+(?:\.\d+)?\s*(?:km|kms|m|mins?|minutes?))$/i)
      if (m?.[1] && m?.[2]) {
        nearbyLocations.push({ name: cleanText(m[1]), distance: cleanText(m[2]) })
      }
    }

    // YouTube videos
    const videos = []
    for (const iframe of document.querySelectorAll('iframe[src*="youtube.com"], iframe[src*="youtu.be"]')) {
      const src = iframe.getAttribute('src') || ''
      if (src) videos.push({ label: iframe.title || 'Project Video', youtubeUrl: src })
    }
    for (const a of document.querySelectorAll('a[href*="youtube.com/watch"], a[href*="youtu.be/"]')) {
      const href = a.getAttribute('href') || ''
      if (href) videos.push({ label: cleanText(a.textContent) || 'Project Video', youtubeUrl: href })
    }

    return {
      name,
      builderName,
      location,
      city,
      tagline: cleanText(document.querySelector('meta[name="description"]')?.getAttribute('content') || ''),
      description,
      reraIds,
      possessionDate,
      constructionStatus,
      landParcelAcres,
      totalTowers,
      floorsPerTower,
      amenities,
      bankApprovals,
      nearbyLocations,
      galleryImages,
      masterPlanImages,
      floorPlanImages,
      videos,
      unitConfigs,
      textLines: textLines.slice(0, 800),
    }
  }

  function mergeDomSnapshots(base, extra) {
    return {
      ...base,
      name: base.name || extra.name,
      builderName: base.builderName || extra.builderName,
      location: base.location || extra.location,
      city: base.city || extra.city,
      description: base.description.length >= extra.description.length ? base.description : extra.description,
      possessionDate: base.possessionDate || extra.possessionDate,
      constructionStatus: base.constructionStatus || extra.constructionStatus,
      landParcelAcres: base.landParcelAcres || extra.landParcelAcres,
      totalTowers: base.totalTowers || extra.totalTowers,
      floorsPerTower: base.floorsPerTower || extra.floorsPerTower,
      reraIds: Array.from(new Set([...base.reraIds, ...extra.reraIds])),
      amenities: Array.from(new Set([...base.amenities, ...extra.amenities])),
      bankApprovals: Array.from(new Set([...base.bankApprovals, ...extra.bankApprovals])),
      nearbyLocations: [...base.nearbyLocations, ...extra.nearbyLocations],
      galleryImages: Array.from(new Set([...base.galleryImages, ...extra.galleryImages])),
      masterPlanImages: Array.from(new Set([...base.masterPlanImages, ...extra.masterPlanImages])),
      floorPlanImages: Array.from(new Set([...base.floorPlanImages, ...extra.floorPlanImages])),
      videos: [...base.videos, ...extra.videos],
      unitConfigs: [...base.unitConfigs, ...extra.unitConfigs],
      textLines: Array.from(new Set([...base.textLines, ...extra.textLines])).slice(0, 1200),
    }
  }

  async function walkSafeTabsAndExtract(setStatus) {
    let combined = extractDomData()

    const candidateButtons = Array.from(
      document.querySelectorAll("[role='tab'], .nav-link, .tab, button, [class*='tab' i]"),
    ).filter((el) => {
      if (!(el instanceof HTMLElement) || el.closest('#propcinity-housiey-widget, header, footer, nav, form')) {
        return false
      }
      const rect = el.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return false
      const label = cleanText(el.textContent)
      if (!label || label.length > 45) return false
      if (UNSAFE_BTN_RE.test(label)) return false
      return SAFE_TAB_RE.test(label)
    })

    const clickedLabels = new Set()
    for (let i = 0; i < candidateButtons.length && i < 15; i += 1) {
      const btn = candidateButtons[i]
      const label = cleanText(btn.textContent)
      if (clickedLabels.has(label.toLowerCase())) continue
      clickedLabels.add(label.toLowerCase())

      setStatus(`Reading tab "${label}" (${clickedLabels.size})...`)
      try {
        btn.click()
        await sleep(350)
        const bhkHint = label.match(BHK_RE)?.[1] || ''
        combined = mergeDomSnapshots(combined, extractDomData(bhkHint))
      } catch {
        // Skip unclickable tab
      }
    }

    return {
      sourceUrl: window.location.href,
      capturedAt: new Date().toISOString(),
      title: document.title || '',
      metaDescription:
        document.querySelector('meta[name="description"]')?.getAttribute('content') || '',
      nextData: readNextData(),
      jsonLd: readJsonLd(),
      apiPayloads,
      dom: combined,
    }
  }

  // Floating Widget UI
  let metaEl = null
  let statusEl = null
  let actionLinkEl = null
  let originRowEl = null
  let originInputEl = null
  let importBtn = null

  function updatePreview(customStatus, tone) {
    if (metaEl) {
      const quick = extractDomData()
      const apiCount = Object.keys(apiPayloads).length
      metaEl.textContent = `${quick.unitConfigs.length} unit(s) · ${quick.floorPlanImages.length} floor plan(s) · ${quick.galleryImages.length} photo(s) · ${quick.reraIds.length} RERA${apiCount ? ` · ${apiCount} API` : ''}`
    }
    if (originRowEl) {
      originRowEl.style.display = targetOriginLabel ? 'none' : 'flex'
    }
    if (statusEl && customStatus !== undefined) {
      statusEl.textContent = customStatus
      statusEl.style.color =
        tone === 'error' ? '#b91c1c' : tone === 'success' ? '#047857' : '#475569'
    }
  }

  function mountWidget() {
    if (document.getElementById('propcinity-housiey-widget')) return
    const root = document.createElement('div')
    root.id = 'propcinity-housiey-widget'
    Object.assign(root.style, {
      position: 'fixed',
      right: '16px',
      bottom: '16px',
      zIndex: '2147483647',
      width: '330px',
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
    title.textContent = 'Propcinity Housiey Importer'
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
    metaEl.style.marginBottom = '6px'

    statusEl = document.createElement('div')
    statusEl.style.fontSize = '11px'
    statusEl.style.marginBottom = '8px'
    statusEl.style.minHeight = '15px'
    statusEl.textContent = targetOriginLabel
      ? `Target: ${targetOriginLabel} (imports as Draft)`
      : 'Open Propcinity /admin/projects once to link target URL.'

    actionLinkEl = document.createElement('a')
    actionLinkEl.target = '_blank'
    actionLinkEl.rel = 'noopener noreferrer'
    Object.assign(actionLinkEl.style, {
      display: 'none',
      marginBottom: '8px',
      fontSize: '12px',
      fontWeight: '700',
      color: '#2563eb',
      textDecoration: 'underline',
    })

    // Inline quick Admin URL bar when no Propcinity origin has been linked yet
    originRowEl = document.createElement('div')
    Object.assign(originRowEl.style, {
      display: targetOriginLabel ? 'none' : 'flex',
      gap: '6px',
      marginBottom: '8px',
    })
    originInputEl = document.createElement('input')
    originInputEl.type = 'url'
    originInputEl.placeholder = 'https://propcinity.in or http://localhost:3000'
    originInputEl.value = targetOriginLabel || 'https://propcinity.in'
    Object.assign(originInputEl.style, {
      flex: '1',
      padding: '6px 8px',
      borderRadius: '7px',
      border: '1px solid #cbd5e1',
      fontSize: '11px',
      color: '#0f172a',
    })
    const saveOriginBtn = document.createElement('button')
    saveOriginBtn.type = 'button'
    saveOriginBtn.textContent = 'Link'
    Object.assign(saveOriginBtn.style, {
      padding: '6px 10px',
      borderRadius: '7px',
      border: '1px solid #cbd5e1',
      background: '#f1f5f9',
      color: '#0f172a',
      fontWeight: '700',
      fontSize: '11px',
      cursor: 'pointer',
    })
    saveOriginBtn.onclick = () => {
      const val = originInputEl.value.trim()
      if (!val) return
      chrome.runtime.sendMessage(
        { type: 'PROPCINITY_REGISTER_ADMIN_ORIGIN', origin: val },
        (res) => {
          if (res?.ok) {
            targetOriginLabel = res.origin
            updatePreview(`Linked to ${res.origin}`, 'success')
          } else {
            updatePreview('Enter a valid URL like https://propcinity.in', 'error')
          }
        },
      )
    }
    originRowEl.append(originInputEl, saveOriginBtn)

    importBtn = document.createElement('button')
    importBtn.type = 'button'
    importBtn.textContent = 'Walk Plans & Import Draft to Propcinity'
    Object.assign(importBtn.style, {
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

    importBtn.onclick = async () => {
      importBtn.disabled = true
      importBtn.style.opacity = '0.65'
      actionLinkEl.style.display = 'none'
      try {
        // Auto-save inline Admin URL if user typed/kept it before clicking Import
        if (!targetOriginLabel && originInputEl?.value.trim()) {
          await new Promise((resolve) => {
            chrome.runtime.sendMessage(
              { type: 'PROPCINITY_REGISTER_ADMIN_ORIGIN', origin: originInputEl.value.trim() },
              (res) => {
                if (res?.ok) targetOriginLabel = res.origin
                resolve()
              },
            )
          })
        }
        const capture = await walkSafeTabsAndExtract((msg) => updatePreview(msg))
        updatePreview('Uploading property + mirroring unit plans to Propcinity...')
        const res = await chrome.runtime.sendMessage({
          type: 'PROPCINITY_SUBMIT_HOUSIEY',
          capture,
        })
        if (!res?.ok) {
          if (res?.needsOrigin) targetOriginLabel = ''
          updatePreview(res?.error || 'Import failed.', 'error')
        } else {
          const sum = res.summary || {}
          updatePreview(
            `Imported "${res.name}" (${sum.unitConfigsCount ?? 0} units, ${sum.mirroredImagesCount ?? 0} images saved)!`,
            'success',
          )
          if (res.editUrl) {
            actionLinkEl.href = res.editUrl
            actionLinkEl.textContent = 'Open Draft in Propcinity Admin ->'
            actionLinkEl.style.display = 'block'
          }
        }
      } catch (err) {
        updatePreview(err instanceof Error ? err.message : 'Import failed.', 'error')
      } finally {
        importBtn.disabled = false
        importBtn.style.opacity = '1'
      }
    }

    root.append(header, metaEl, statusEl, originRowEl, actionLinkEl, importBtn)
    document.body.appendChild(root)
    updatePreview()
  }

  chrome.runtime.sendMessage({ type: 'PROPCINITY_GET_PENDING_CAPTURE' }, (res) => {
    if (chrome.runtime.lastError) return
    targetOriginLabel = res?.propcinityOrigin || ''
    mountWidget()
  })
})()
