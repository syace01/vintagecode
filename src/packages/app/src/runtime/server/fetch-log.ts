/**
 * One line for every request to the server — no more, no fewer. A request that fails also writes one line, so a
 * support log can count what the app asked for and when it stopped working, instead of reading a stream of
 * partial messages.
 */
const MAX_URL = 120

export type RequestLog = (line: string) => void

function addressOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input
  if (input instanceof URL) return input.href

  return input.url
}

/** The path and query only: a log line does not need the host, and the host can hold a token. */
function shortAddress(input: RequestInfo | URL) {
  const text = addressOf(input)

  try {
    const url = new URL(text, "http://local")
    const path = `${url.pathname}${url.search}`

    return path.length > MAX_URL ? `${path.slice(0, MAX_URL)}…` : path
  } catch {
    return text.slice(0, MAX_URL)
  }
}

function methodOf(input: RequestInfo | URL, init?: RequestInit): string {
  if (init?.method) return init.method.toUpperCase()
  if (typeof input === "object" && "method" in input && typeof input.method === "string") return input.method.toUpperCase()

  return "GET"
}

/**
 * Wraps `fetch` so each call writes one line when it settles. A logger that throws cannot break the request it
 * describes, which is the only reason this file needs a `try`.
 */
export function withRequestLog(
  fetchImpl: typeof globalThis.fetch,
  log: RequestLog,
  now: () => number = Date.now,
): typeof globalThis.fetch {
  let next = 0

  return ((input: RequestInfo | URL, init?: RequestInit) => {
    const id = ++next
    const method = methodOf(input, init)
    const path = shortAddress(input)
    const started = now()

    const line = (outcome: string) => {
      try {
        log(`api #${id} ${method} ${path} ${outcome} ${Math.max(0, now() - started)} ms`)
      } catch {
        // The log must never fail the request.
      }
    }

    return fetchImpl(input, init).then(
      (response) => {
        line(String(response.status))

        return response
      },
      (error: unknown) => {
        line(error instanceof Error ? `failed (${error.name})` : "failed")

        throw error
      },
    )
  }) as typeof globalThis.fetch
}
