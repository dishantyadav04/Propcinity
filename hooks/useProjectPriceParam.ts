'use client'

import { useSyncExternalStore } from 'react'

const subscribeNoop = () => () => {}

function readPriceParam(): number | null {
  if (typeof window === 'undefined') return null
  const raw = new URLSearchParams(window.location.search).get('price')
  if (!raw) return null
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 500_000 || n > 500_000_000) return null
  return Math.round(n)
}

/**
 * Reads an optional `?price=<INR>` query parameter (passed when opening a loan
 * calculator from a project page) without breaking static prerendering.
 */
export function useProjectPriceParam(): number | null {
  return useSyncExternalStore(subscribeNoop, readPriceParam, () => null)
}
