import type { Project } from '@/types/project'
import { medianPricePerSqft } from './project-metrics'

const norm = (s?: string | null) => (s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export interface PriceBenchmark {
  scope: 'locality' | 'city'
  scopeLabel: string
  peerCount: number
  medianPpsf: number
  projectPpsf: number
  deltaPct: number // negative = cheaper than peers
  band: 'below' | 'in_line' | 'above'
}

/** Compares a project's price/sq ft with other published projects. Returns null when there are too few peers. */
export function computeBenchmark(project: Project, all: Project[], minPeers = 3): PriceBenchmark | null {
  const mine = medianPricePerSqft(project)
  if (!mine) return null
  const priced = all
    .filter((p) => p.id !== project.id && norm(p.city) === norm(project.city))
    .map((p) => ({ p, v: medianPricePerSqft(p) }))
    .filter((x): x is { p: Project; v: number } => x.v != null)

  let peers = priced.filter((x) => norm(x.p.location) === norm(project.location))
  let scope: PriceBenchmark['scope'] = 'locality'
  let scopeLabel = project.location
  if (peers.length < minPeers) {
    peers = priced
    scope = 'city'
    scopeLabel = project.city
  }
  if (peers.length < minPeers) return null

  const med = median(peers.map((x) => x.v))
  const deltaPct = ((mine - med) / med) * 100
  return {
    scope, scopeLabel, peerCount: peers.length,
    medianPpsf: Math.round(med), projectPpsf: Math.round(mine),
    deltaPct: Math.round(deltaPct * 10) / 10,
    band: deltaPct <= -5 ? 'below' : deltaPct >= 5 ? 'above' : 'in_line',
  }
}
