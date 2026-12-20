import * as Sentry from '@sentry/nextjs'

export const onRequestError = Sentry.captureRequestError

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Node-only guards live in a separate module so the Edge bundle never
    // contains `process.stdout` / `process.stderr` or `node:events` imports.
    const { guardNodeProcessStreams } = await import('./lib/node-process-guards')
    guardNodeProcessStreams()
    await import('./sentry.server.config')
  }
  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config')
  }
}
