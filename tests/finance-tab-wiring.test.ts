import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  FINANCE_TAB_IDS,
  PROJECT_TAB_IDS,
  RERA_TAB_IDS,
  isFinanceSectionHash,
  isReraSectionHash,
  resolveProjectTabHash,
} from '@/lib/project-tabs'

describe('project, finance, and RERA sections wiring', () => {
  it('keeps top project tabs strictly for project info without finance, bank-approvals, or rera', () => {
    expect(PROJECT_TAB_IDS as readonly string[]).not.toContain('finance')
    expect(PROJECT_TAB_IDS as readonly string[]).not.toContain('bank-approvals')
    expect(PROJECT_TAB_IDS as readonly string[]).not.toContain('rera')
    expect(PROJECT_TAB_IDS).toContain('pricing')
    expect(PROJECT_TAB_IDS).toContain('builder')
  })

  it('defines dedicated horizontal finance and RERA sub-tabs', () => {
    expect(FINANCE_TAB_IDS).toEqual(['cost-emi', 'eligibility', 'offers', 'carry', 'what-if', 'risk'])
    expect(RERA_TAB_IDS).toEqual([
      'overview',
      'construction',
      'buildings',
      'sales',
      'financials',
      'legal',
      'professionals',
      'complaints',
      'changelog',
    ])
  })

  it('routes #finance and #rera hashes to their standalone sections', () => {
    expect(isFinanceSectionHash('#finance')).toBe(true)
    expect(isFinanceSectionHash('#section-finance')).toBe(true)
    expect(isFinanceSectionHash('#bank-approvals')).toBe(true)
    expect(isFinanceSectionHash('#section-bank-approvals')).toBe(true)
    expect(isFinanceSectionHash('#rera')).toBe(false)
    expect(isFinanceSectionHash('')).toBe(false)

    expect(isReraSectionHash('#rera')).toBe(true)
    expect(isReraSectionHash('#section-rera')).toBe(true)
    expect(isReraSectionHash('#rera-dossier')).toBe(true)
    expect(isReraSectionHash('#finance')).toBe(false)
    expect(isReraSectionHash('')).toBe(false)

    expect(resolveProjectTabHash('#section-pricing')).toBe('pricing')
    expect(resolveProjectTabHash('#rera')).toBeNull()
    expect(resolveProjectTabHash('#finance')).toBeNull()
    expect(resolveProjectTabHash('#bank-approvals')).toBeNull()
    expect(resolveProjectTabHash('')).toBeNull()
  })

  it('renders standalone Finance and RERA sections below project details in order', () => {
    const detailSource = readFileSync(
      resolve(process.cwd(), 'components/property/ProjectDetailClient.tsx'),
      'utf8',
    )
    expect(detailSource).toContain('isFinanceSectionHash')
    expect(detailSource).toContain('isReraSectionHash')
    expect(detailSource).toContain('id="section-finance"')
    expect(detailSource).toContain('id="section-rera"')
    expect(detailSource).toMatch(/<FinanceTab[\s\S]*project=\{project\}/)
    expect(detailSource).toContain('<ReraSection project={project}')
    expect(detailSource).not.toContain("case 'finance':")
    expect(detailSource).not.toContain("case 'bank-approvals':")
    expect(detailSource).not.toContain("case 'rera':")
    expect(detailSource).not.toContain('expandedEMIRow')
    expect(detailSource).not.toContain('<CostOfOwnershipPanel')

    const financeIdx = detailSource.indexOf('id="section-finance"')
    const reraIdx = detailSource.indexOf('id="section-rera"')
    expect(financeIdx).toBeGreaterThan(-1)
    expect(reraIdx).toBeGreaterThan(financeIdx)

    const financeTabSource = readFileSync(
      resolve(process.cwd(), 'components/property/FinanceTab.tsx'),
      'utf8',
    )
    expect(financeTabSource).toContain('<CostOfOwnershipPanel')
    expect(financeTabSource).toContain('aria-label="Finance sections"')
    expect(financeTabSource).toContain('Select configuration to check EMI')

    const reraSectionSource = readFileSync(
      resolve(process.cwd(), 'components/property/ReraSection.tsx'),
      'utf8',
    )
    expect(reraSectionSource).toContain('aria-label="RERA dossier sections"')
    expect(reraSectionSource).toContain('/api/rera-dossiers?ids=')

    const costSource = readFileSync(
      resolve(process.cwd(), 'components/property/CostOfOwnershipPanel.tsx'),
      'utf8',
    )
    expect(costSource).toContain('useFinanceProfile')
    expect(costSource).not.toContain('storage.set(STORAGE_KEYS.FINANCE')
  })
})
