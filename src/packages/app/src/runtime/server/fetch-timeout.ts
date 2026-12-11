/**
 * Every request to the server must end, even when the server stops answering. A long task still streams its
 * events on a connection that never closes on its own, so a streaming request is left alone: it is the
 * connection that carries progress, not one call that waits.
 */
export const REQUEST_TIMEOUT_MS = 5 * 60_000

/** The event and terminal streams: a connection that stays open for as long as the session does. */
const STREAM = /\/(event|global\/event|pty)(\/|\?|$)/

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input
  if (input instanceof URL) return input.href

  return input.url
}

/** A `fetch` that gives every plain request a deadline, and keeps the caller's own signal when it has one. */
export function withTimeout(fetchImpl: typeof globalThis.fetch, timeoutMs = REQUEST_TIMEOUT_MS): typeof globalThis.fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.signal) return fetchImpl(input, init)
    if (STREAM.test(urlOf(input))) return fetchImpl(input, init)

    return fetchImpl(input, { ...init, signal: AbortSignal.timeout(timeoutMs) })
  }) as typeof globalThis.fetch
}
