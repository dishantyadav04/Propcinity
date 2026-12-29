import type { ReraProjectDossier } from '@/lib/rera/types'

export interface LiveSearchMatch {
  reraId: string
  viewId: number | null
  name: string
  promoter: string
  taluka: string
  state: string
  district: string
  pincode: string
  lastModified: string | null
  hasCertificate: boolean
  hasExtensionCertificate: boolean
  mahacritiUrl: string
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#039;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

export function parseMahaReraSearchHtml(html: string): LiveSearchMatch[] {
  const matches: LiveSearchMatch[] = []
  // Split around each result card containing a MahaRERA registration number (# P... or # PR/PC/PM/PP...)
  const blocks = html.split(/(?=#\s*(?:P\d{11}|P[RCMP]\d{13}))/g)

  for (const block of blocks) {
    const idMatch = block.match(/#\s*(P\d{11}|P[RCMP]\d{13})/)
    if (!idMatch) continue
    const reraId = idMatch[1]

    const viewMatch = block.match(/maharerait\.maharashtra\.gov\.in\/public\/project\/view\/(\d+)/)
    const viewId = viewMatch ? Number(viewMatch[1]) : null

    // Extract project title (h4) and promoter (p) right after the registration number
    const h4Match = block.match(/<h4[^>]*>([\s\S]*?)<\/h4>/i)
    const name = h4Match ? stripHtml(h4Match[1]) : reraId

    const pMatches = [...block.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => stripHtml(m[1]))
    const promoter = pMatches.find((t) => t.length > 1 && !t.startsWith('#')) || 'Not reported'

    const getField = (label: string): string => {
      const re = new RegExp(
        `${label}[\\s\\S]{0,120}?<(?:p|span|div|strong)[^>]*>([\\s\\S]*?)<\\/(?:p|span|div|strong)>`,
        'i',
      )
      const m = block.match(re)
      return m ? stripHtml(m[1]) : ''
    }

    const state = getField('State') || 'MAHARASHTRA'
    const district = getField('District') || 'Maharashtra'
    const pincodeMatch = block.match(/Pincode[\s\S]{0,120}?(\d{6})/i)
    const pincode = pincodeMatch ? pincodeMatch[1] : ''
    const lastModMatch = block.match(
      /Last Modified[\s\S]{0,120}?(\d{4}-\d{2}-\d{2}|\d{2}[/-]\d{2}[/-]\d{4})/i,
    )
    const lastModified = lastModMatch ? lastModMatch[1] : null

    const talukaMatch = block.match(/fa-map-marker[^>]*><\/i>\s*([^<]+)/i)
    const taluka = talukaMatch ? stripHtml(talukaMatch[1]) : ''

    const hasCertificate = block.includes('DocProjectCert')
    const hasExtensionCertificate = block.includes('DocProjectExtCert')

    matches.push({
      reraId,
      viewId,
      name,
      promoter,
      taluka,
      state,
      district,
      pincode,
      lastModified,
      hasCertificate,
      hasExtensionCertificate,
      mahacritiUrl: viewId
        ? `https://maharerait.maharashtra.gov.in/public/project/view/${viewId}`
        : 'https://www.maharera.maharashtra.gov.in/projects-search-result',
    })
  }

  const seen = new Set<string>()
  return matches.filter((m) => {
    if (seen.has(m.reraId)) return false
    seen.add(m.reraId)
    return true
  })
}

export async function lookupMahaReraPublic(query: string): Promise<{
  matches: LiveSearchMatch[]
  blockedByCaptcha: boolean
}> {
  const url = new URL('https://www.maharera.maharashtra.gov.in/projects-search-result')
  url.searchParams.set('project_name', query.trim())
  url.searchParams.set('project_location', '')
  url.searchParams.set('project_completion_date', '')
  url.searchParams.set('project_state', '27')
  url.searchParams.set('project_district', '0')
  url.searchParams.set('carpetAreas', '')
  url.searchParams.set('completionPercentages', '')
  url.searchParams.set('project_division', '')
  url.searchParams.set('page', '1')
  url.searchParams.set('op', '')

  const res = await fetch(url.toString(), {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
    signal: AbortSignal.timeout(15000),
    cache: 'no-store',
  })

  if (!res.ok) {
    throw new Error(`MahaRERA search returned HTTP ${res.status}`)
  }

  const html = await res.text()
  if (/enter the captcha/i.test(html)) {
    return { matches: [], blockedByCaptcha: true }
  }

  const matches = parseMahaReraSearchHtml(html)
  return { matches, blockedByCaptcha: false }
}

export async function lookupComplaintCount(projectName: string): Promise<number | null> {
  try {
    const url = new URL('https://www.maharera.maharashtra.gov.in/project-complaint-report')
    url.searchParams.set('project_complaint_division', '0')
    url.searchParams.set('project_complaint_district', '0')
    url.searchParams.set('project_complaint_name', projectName.trim())
    url.searchParams.set('page', '1')
    url.searchParams.set('op', '')

    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': UA, Accept: 'text/html' },
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    })
    if (!res.ok) return null
    const html = await res.text()
    const rowMatch = html.match(
      /<tbody[\s\S]*?<tr[\s\S]*?<td[^>]*>\s*\d+\s*<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>\s*(\d+)\s*<\/td>/i,
    )
    if (!rowMatch) return 0
    return Number(rowMatch[2])
  } catch {
    return null
  }
}

export function buildDossierFromPublicMatch(
  m: LiveSearchMatch,
  complaintCount: number | null,
): ReraProjectDossier {
  const nowIso = new Date().toISOString()
  const docs = []
  if (m.hasCertificate) {
    docs.push({
      id: `cert-${m.reraId}`,
      category: 'Approvals' as const,
      documentName: 'MahaRERA Registration Certificate',
      description: 'Available via official MahaRERA public search certificate viewer',
      fileName: `${m.reraId}_RegistrationCertificate.pdf`,
      uploadDate: m.lastModified || nowIso.slice(0, 10),
      dmsRefNo: m.viewId ? `view:${m.viewId}:DocProjectCert` : 'official-portal',
    })
  }
  if (m.hasExtensionCertificate) {
    docs.push({
      id: `ext-${m.reraId}`,
      category: 'Approvals' as const,
      documentName: 'MahaRERA Extension Certificate',
      description: 'Project extension certificate listed on MahaRERA public directory',
      fileName: `${m.reraId}_ExtensionCertificate.pdf`,
      uploadDate: m.lastModified || nowIso.slice(0, 10),
      dmsRefNo: m.viewId ? `view:${m.viewId}:DocProjectExtCert` : 'official-portal',
    })
  }

  return {
    reraId: m.reraId,
    mahareraViewId: m.viewId || 0,
    name: m.name,
    status: 'Active',
    mahareraCurrentStatus: 'Listed in MahaRERA Public Directory',
    projectType: m.reraId.startsWith('PC')
      ? 'Commercial'
      : m.reraId.startsWith('PM')
        ? 'Mixed'
        : m.reraId.startsWith('PP')
          ? 'Plotted'
          : 'Registered Project',
    acknowledgementNo: 'Verify on MahaCRITI',
    registrationDate: m.lastModified || '',
    originalCompletionDate: '',
    revisedCompletionDate: '',

    trackingTier: 'indexed',
    lastSyncedAt: nowIso,
    trackingSince: null,
    subscriberCount: 0,
    sourceLabel:
      'Live MahaRERA Public Directory (www.maharera.maharashtra.gov.in). Deep MahaCRITI tabs (inventory, sales, Form 1/2/3 costs, milestones, litigation) are CAPTCHA-gated on MahaCRITI and require an official feed, licensed RERA API, or JSON import.',
    officialMahaReraUrl: m.mahacritiUrl,
    isSampleData: false,
    fieldCompleteness: 'partial',

    builderBrand: m.promoter,
    builderSlug: m.promoter.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    promoterRawName: m.promoter,
    promoterOrgType: 'Registered Promoter',
    promoterAddress: `${m.taluka ? m.taluka + ', ' : ''}${m.district}, ${m.state}`,

    land: {
      ulbType: 'Available on MahaCRITI (CAPTCHA-gated)',
      landAreaSqm: 0,
      proposedLandAreaSqm: 0,
      plotNumber: 'Verify on MahaCRITI',
      aggregateAreaSqm: 0,
      totalPermissibleFsiSqm: 0,
      proposedBuiltUpAreaSqm: 0,
    },
    address: {
      addressLine: m.taluka || m.district,
      street: '—',
      locality: m.taluka || m.district,
      village: m.taluka || '—',
      taluka: m.taluka || '—',
      district: m.district,
      state: m.state,
      pincode: m.pincode || '—',
    },
    boundaries: { east: '—', west: '—', north: '—', south: '—' },
    geo: { latitude: null, longitude: null, isValid: false },

    totalBuildings: 0,
    totalUnits: 0,
    soldUnits: 0,

    constructionProgress: [],
    changelog: m.lastModified
      ? [
          {
            id: `live-mod-${m.reraId}`,
            date: m.lastModified,
            detectedAt: nowIso,
            category: 'STATUS',
            severity: 'info',
            summary: `MahaRERA public directory Last Modified recorded as ${m.lastModified}${
              typeof complaintCount === 'number' ? ` · ${complaintCount} project complaint(s) listed` : ''
            }`,
          },
        ]
      : [],

    buildings: [],
    floorSummary: [],
    parking: [],
    sales: [],
    financials: {
      engineerName: 'Available via MahaCRITI / Licensed API',
      engineerLicenseNo: '—',
      buildingCosts: [],
      developmentCost: { estimatedCostInr: 0, costIncurredInr: 0, workDonePct: 0, balanceCostInr: 0 },
      designatedBank: {
        bankName: 'Available via MahaCRITI / Licensed API',
        branchName: '—',
        bankAddress: '—',
        accountStatusNote: 'Deep MahaCRITI financial disclosures require official API/feed or manual JSON import.',
      },
      encumbrances: [],
    },
    litigations: [],
    documents: docs,
    professionals: [],
    sroMemberships: [],
    complaints:
      typeof complaintCount === 'number' && complaintCount > 0
        ? [
            {
              id: `cmp-summary-${m.reraId}`,
              complaintNo: `${complaintCount} complaint(s) on MahaRERA`,
              complaintType: 'Regular',
              complainantRole: 'Buyer',
              complainantLabel: 'View itemized list on MahaRERA',
              respondentLabel: m.promoter,
              filingDate: m.lastModified || nowIso.slice(0, 10),
              status: 'Listed on Project Complaint Report',
              isEscalated: false,
            },
          ]
        : [],
  }
}
