/**
 * Three calls reach the key server: the status check, the activation and the claim poll. Two waits and a
 * breaker make them behave: an answer that never came is tried again with a longer wait, and a server that has
 * failed five times in a row is left alone for a minute instead of being hit by every attempt.
 *
 * Only a request that never arrived counts as a failure. A 400 or a 404 is an answer: trying it again would not
 * change it.
 */
export const BREAKER_FAILURES = 5

export const BREAKER_COOLDOWN_MS = 60_000

/** Two retries: the first after 500 ms, the second after 1 s. A third adds a wait nobody would sit through. */
export const RETRY_WAITS_MS = [500, 1_000] as const

export type BreakerState = {
  readonly failures: number
  /** When the breaker opened; `undefined` while it is closed. */
  readonly openedAt?: number
}

export const INITIAL_BREAKER: BreakerState = Object.freeze({ failures: 0 })

export function breakerOpen(state: BreakerState, now: number): boolean {
  return state.openedAt !== undefined && now - state.openedAt < BREAKER_COOLDOWN_MS
}

/** After the cooldown one request may try again: it closes the breaker or opens it for another minute. */
export function breakerRecord(state: BreakerState, outcome: "ok" | "failed", now: number): BreakerState {
  if (outcome === "ok") return INITIAL_BREAKER
  if (state.openedAt !== undefined && now - state.openedAt < BREAKER_COOLDOWN_MS) return state

  // The one trial after the cooldown failed: the server is still down, so wait another minute rather than
  // spending five more failures to learn the same thing.
  if (state.openedAt !== undefined) return { failures: BREAKER_FAILURES, openedAt: now }
  const failures = state.failures + 1

  return failures >= BREAKER_FAILURES ? { failures, openedAt: now } : { failures }
}

export class GateUnreachable extends Error {
  constructor(message = "the key server did not answer") {
    super(message)
    this.name = "GateUnreachable"
  }
}

export function createKeyServerClient(options: {
  fetch: typeof globalThis.fetch
  now?: () => number
  sleep?: (ms: number) => Promise<void>
  waits?: readonly number[]
}) {
  const now = options.now ?? Date.now
  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)))
  const waits = options.waits ?? RETRY_WAITS_MS
  let breaker: BreakerState = INITIAL_BREAKER

  const request = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (breakerOpen(breaker, now())) throw new GateUnreachable("the key server is resting after five failures")

    for (let attempt = 0; ; attempt++) {
      try {
        const response = await options.fetch(input, init)

        // A 5xx is the server saying it cannot work now; a 4xx is an answer and is returned as it is.
        if (response.status >= 500 && attempt < waits.length) {
          await sleep(waits[attempt]!)
          continue
        }

        breaker = breakerRecord(breaker, response.status >= 500 ? "failed" : "ok", now())

        return response
      } catch (error) {
        breaker = breakerRecord(breaker, "failed", now())

        if (attempt < waits.length) {
          await sleep(waits[attempt]!)
          continue
        }

        throw error
      }
    }
  }

  return {
    request,
    isOpen: () => breakerOpen(breaker, now()),
    state: () => breaker,
  }
}
