import { describe, expect, it } from 'vitest'
import type { Project, UnitConfig } from '@/types/project'
import { computeBenchmark } from '@/lib/price-benchmark'

function unit(ppsF: number): UnitConfig {
  return { id: `u-${ppsF}`, type: '2BHK', area: 1000, price: ppsF * 1000, priceIsPlus: false, pricePerSqFt: ppsF }
}

function project(id: string, location: string, ppsF: number, city = 'Pune'): Project {
  return {
    id,
    slug: id,
    name: id,
    builderName: 'Builder',
    location,
    city,
    lat: 0,
    lng: 0,
    tagline: '',
    description: '',
    reraStatus: 'registered',
    reraId: '',
    possessionDate: '2027-01-01',
    unitConfigs: [unit(ppsF)],
    pros: [],
    cons: [],
    amenities: [],
    images: [],
    constructionStatus: 'under_construction',
    constructionPercent: null,
    litigation: false,
    isPublished: true,
  }
}

describe('computeBenchmark', () => {
  it('uses locality peers when there are at least three', () => {
    const subject = project('subject', 'Baner', 10_000)
    const all = [subject, project('a', 'Baner', 10_000), project('b', 'Baner', 10_000), project('c', 'Baner', 10_000)]
    const b = computeBenchmark(subject, all)
    expect(b?.scope).toBe('locality')
    expect(b?.peerCount).toBe(3)
  })

  it('falls back to city peers when locality has fewer than three', () => {
    const subject = project('subject', 'Baner', 10_000)
    const all = [
      subject,
      project('a', 'Baner', 10_000),
      project('b', 'Baner', 10_000),
      project('c', 'Kothrud', 10_000),
      project('d', 'Kothrud', 10_000),
      project('e', 'Wakad', 10_000),
      project('f', 'Wakad', 10_000),
      project('g', 'Hinjewadi', 10_000),
    ]
    const b = computeBenchmark(subject, all)
    expect(b?.scope).toBe('city')
    expect(b?.peerCount).toBe(7)
  })

  it('returns null with fewer than three peers anywhere', () => {
    const subject = project('subject', 'Baner', 10_000)
    const all = [subject, project('a', 'Baner', 10_000), project('b', 'Kothrud', 10_000)]
    expect(computeBenchmark(subject, all)).toBeNull()
  })

  it('treats exactly -5% as below and +5% as above', () => {
    const peers = [project('a', 'Baner', 10_000), project('b', 'Baner', 10_000), project('c', 'Baner', 10_000)]
    expect(computeBenchmark(project('subject', 'Baner', 9_500), [project('subject', 'Baner', 9_500), ...peers])?.band).toBe('below')
    expect(computeBenchmark(project('subject', 'Baner', 10_500), [project('subject', 'Baner', 10_500), ...peers])?.band).toBe('above')
    expect(computeBenchmark(project('subject', 'Baner', 10_400), [project('subject', 'Baner', 10_400), ...peers])?.band).toBe('in_line')
  })
})
