import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  FINANCE_TAB_IDS,
  PROJECT_TAB_IDS,
  isFinanceSectionHash,
  resolveProjectTabHash,
} from '@/lib/project-tabs'

describe('project and finance sections wiring', () => {
  it('keeps project tabs strictly for project info without finance or bank-approvals', () => {
    expect(PROJECT_TAB_IDS as readonly string[]).not.toContain('finance')
    expect(PROJECT_TAB_IDS as readonly string[]).not.toContain('bank-approvals')
    expect(PROJECT_TAB_IDS).toContain('rera')
    expect(PROJECT_TAB_IDS).toContain('pricing')
    expect(PROJECT_TAB_IDS).toContain('builder')
  })

  it('defines dedicated horizontal finance sub-tabs starting with cost-emi and eligibility', () => {
    expect(FINANCE_TAB_IDS).toEqual(['cost-emi', 'eligibility', 'offers', 'carry', 'what-if', 'risk'])
  })

  it('resolves project tab hashes and routes #finance and legacy #bank-approvals to the standalone finance section', () => {
    expect(isFinanceSectionHash('#finance')).toBe(true)
    expect(isFinanceSectionHash('#section-finance')).toBe(true)
    expect(isFinanceSectionHash('#bank-approvals')).toBe(true)
    expect(isFinanceSectionHash('#section-bank-approvals')).toBe(true)
    expect(isFinanceSectionHash('#rera')).toBe(false)
    expect(isFinanceSectionHash('')).toBe(false)

    expect(resolveProjectTabHash('#rera')).toBe('rera')
    expect(resolveProjectTabHash('#section-pricing')).toBe('pricing')
    expect(resolveProjectTabHash('#finance')).toBeNull()
    expect(resolveProjectTabHash('#bank-approvals')).toBeNull()
    expect(resolveProjectTabHash('')).toBeNull()
  })

  it('renders standalone Finance section below project details and removes inline EMI toggle from Pricing', () => {
    const detailSource = readFileSync(
      resolve(process.cwd(), 'components/property/ProjectDetailClient.tsx'),
      'utf8',
    )
    expect(detailSource).toContain('isFinanceSectionHash')
    expect(detailSource).toContain('id="section-finance"')
    expect(detailSource).toContain('<FinanceTab project={project} />')
    expect(detailSource).not.toContain("case 'finance':")
    expect(detailSource).not.toContain("case 'bank-approvals':")
    expect(detailSource).not.toContain('expandedEMIRow')
    expect(detailSource).not.toContain('<CostOfOwnershipPanel')

    const financeTabSource = readFileSync(
      resolve(process.cwd(), 'components/property/FinanceTab.tsx'),
      'utf8',
    )
    expect(financeTabSource).toContain('<CostOfOwnershipPanel')
    expect(financeTabSource).toContain('aria-label="Finance sections"')
    expect(financeTabSource).toContain('Select configuration to check EMI')

    const costSource = readFileSync(
      resolve(process.cwd(), 'components/property/CostOfOwnershipPanel.tsx'),
      'utf8',
    )
    expect(costSource).toContain('useFinanceProfile')
    expect(costSource).not.toContain('storage.set(STORAGE_KEYS.FINANCE')
  })
})
