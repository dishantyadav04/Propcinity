import { createHash } from 'crypto'
import { NextResponse } from 'next/server'

/**
 * Generates a weak ETag (`W/"..."`) from a serialized response body.
 * Weak ETags allow proxies/CDNs to apply Brotli/gzip compression while
 * preserving conditional `If-None-Match` -> `304 Not Modified` semantics.
 */
export function generateWeakEtag(payload: string): string {
  const hash = createHash('sha256').update(payload).digest('hex').slice(0, 20)
  return `W/"${hash}"`
}

function normalizeTag(tag: string): string {
  const trimmed = tag.trim()
  return trimmed.startsWith('W/') ? trimmed.slice(2).trim() : trimmed
}

/**
 * RFC 9110 §8.8.3.2 weak comparison for `If-None-Match`.
 */
export function isEtagMatch(ifNoneMatchHeader: string | null, currentEtag: string): boolean {
  if (!ifNoneMatchHeader) return false
  const trimmed = ifNoneMatchHeader.trim()
  if (trimmed === '*') return true

  const target = normalizeTag(currentEtag)
  return trimmed
    .split(',')
    .map(normalizeTag)
    .some((candidate) => candidate === target)
}

/**
 * Returns a JSON `NextResponse` with a weak `ETag` header, or `304 Not Modified`
 * when the client's `If-None-Match` matches the current payload hash.
 */
export function jsonWithEtag(
  request: Request | undefined,
  data: unknown,
  init?: { status?: number; headers?: Record<string, string> },
): NextResponse {
  const body = JSON.stringify(data)
  const etag = generateWeakEtag(body)
  const extraHeaders = init?.headers ?? {}

  const ifNoneMatch = request?.headers.get('if-none-match') ?? null
  if (isEtagMatch(ifNoneMatch, etag)) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ...extraHeaders,
        ETag: etag,
      },
    })
  }

  return new NextResponse(body, {
    status: init?.status ?? 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
      ETag: etag,
    },
  })
}
