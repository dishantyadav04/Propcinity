import { setMaxListeners } from 'node:events'

/**
 * Node-only process hardening.
 *
 * Kept in its own module and imported dynamically from `instrumentation.ts`
 * under the `NEXT_RUNTIME === 'nodejs'` check so the Edge bundle never
 * references `process.stdout` / `process.stderr` or `node:events`.
 */

// Prevent EPIPE crashes when the terminal/IDE disconnects from stdout/stderr
// mid-session (common on Windows) — without this, an unhandled EPIPE write
// error takes down the entire dev server.
function guardAgainstEpipe(stream: NodeJS.WriteStream) {
  stream.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EPIPE') return
    throw err
  })
}

export function guardNodeProcessStreams() {
  guardAgainstEpipe(process.stdout)
  guardAgainstEpipe(process.stderr)

  // Raise the events listener cap defensively to avoid spurious
  // MaxListenersExceededWarning (Serwist + Sentry add close listeners to
  // ServerResponse objects).
  try {
    setMaxListeners(20)
  } catch {
    // swallow — defensive only
  }
}
