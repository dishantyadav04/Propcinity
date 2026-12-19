import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PROJECT_TAB_IDS, resolveProjectTabHash } from '@/lib/project-tabs'
import { GUEST_LIMITS } from '@/lib/guest-config'

describe('project tabs wiring', () => {
  it('places finance right after rera and before builder without bank-approvals', () => {
    const reraIndex = PROJECT_TAB_IDS.indexOf('rera')
    const financeIndex = PROJECT_TAB_IDS.indexOf('finance')
    const builderIndex = PROJECT_TAB_IDS.indexOf('builder')

    expect(reraIndex).toBeGreaterThan(-1)
    expect(financeIndex).toBe(reraIndex + 1)
    expect(builderIndex).toBe(financeIndex + 1)
    expect(PROJECT_TAB_IDS as readonly string[]).not.toContain('bank-approvals')
  })

  it('aliases legacy #bank-approvals hashes to finance', () => {
    expect(resolveProjectTabHash('#bank-approvals')).toBe('finance')
    expect(resolveProjectTabHash('#section-bank-approvals')).toBe('finance')
    expect(resolveProjectTabHash('#finance')).toBe('finance')
    expect(resolveProjectTabHash('#section-finance')).toBe('finance')
    expect(resolveProjectTabHash('#rera')).toBe('rera')
    expect(resolveProjectTabHash('')).toBeNull()
    expect(resolveProjectTabHash('#unknown-tab')).toBeNull()
  })

  it('includes finance in guest lockedTabs', () => {
    expect(GUEST_LIMITS.project.lockedTabs).toContain('finance')
  })

  it('wires FinanceTab, RiskFlags, and shared finance profile into project components', () => {
    const detailSource = readFileSync(
      resolve(process.cwd(), 'components/property/ProjectDetailClient.tsx'),
      'utf8',
    )
    expect(detailSource).toContain('resolveProjectTabHash')
    expect(detailSource).toContain("case 'finance':")
    expect(detailSource).not.toContain("case 'bank-approvals':")
    expect(detailSource).toContain('<FinanceTab project={project} />')
    expect(detailSource).toContain('<RiskFlags')
    expect(detailSource).toContain('Open full finance plan')

    const costSource = readFileSync(
      resolve(process.cwd(), 'components/property/CostOfOwnershipPanel.tsx'),
      'utf8',
    )
    expect(costSource).toContain('useFinanceProfile')
    expect(costSource).not.toContain('storage.set(STORAGE_KEYS.FINANCE')
  })
})
