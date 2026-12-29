// lib/agent-host.ts
// Edge- and browser-safe host/origin helpers for the dedicated agent portal
// subdomain (agent.propcinity.in in production, agent.localhost:3000 in local dev).

import { extractHostname } from './admin-host'

const DEFAULT_AGENT_ORIGIN = 'https://agent.propcinity.in'

function normalizeOrigin(raw: string | undefined, fallback: string): string {
  const value = (raw || '').trim()
  if (!value) return fallback
  try {
    return new URL(value).origin
  } catch {
    return fallback
  }
}

export function getAgentOrigin(): string {
  return normalizeOrigin(process.env.NEXT_PUBLIC_AGENT_URL, DEFAULT_AGENT_ORIGIN)
}

export function getAgentHostname(): string {
  return new URL(getAgentOrigin()).hostname.toLowerCase()
}

/**
 * Returns true when the Host header targets the dedicated agent subdomain:
 * - Configured agent hostname (defaults to `agent.propcinity.in`)
 * - Local development subdomain (`agent.localhost`)
 */
export function isAgentHost(hostHeader: string | null | undefined): boolean {
  const hostname = extractHostname(hostHeader)
  if (!hostname) return false
  return hostname === getAgentHostname() || hostname === 'agent.localhost'
}

/**
 * Builds an absolute URL on the agent portal subdomain (used in invite emails
 * and admin copy-link modals).
 */
export function agentSiteUrl(path = '/'): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return `${getAgentOrigin()}${normalizedPath}`
}
