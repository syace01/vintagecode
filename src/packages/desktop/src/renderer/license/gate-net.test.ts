import { describe, expect, test } from "bun:test"
import {
  BREAKER_COOLDOWN_MS,
  BREAKER_FAILURES,
  breakerOpen,
  breakerRecord,
  createKeyServerClient,
  INITIAL_BREAKER,
} from "./gate-net"

function setup(outcomes: Array<() => Promise<Response>>) {
  const waits: number[] = []
  const calls: number[] = []
  let clock = 1_000
  let index = 0

  const client = createKeyServerClient({
    fetch: (() => {
      const outcome = outcomes[Math.min(index, outcomes.length - 1)]!
      calls.push(index++)
      clock += 10

      return outcome()
    }) as unknown as typeof globalThis.fetch,
    now: () => clock,
    sleep: (ms) => {
      waits.push(ms)
      clock += ms

      return Promise.resolve()
    },
  })

  return { client, waits, calls, at: (time: number) => (clock = time) }
}

const ok = () => Promise.resolve(new Response("ok", { status: 200 }))
const answer = (status: number) => () => Promise.resolve(new Response("no", { status }))
const fail = () => Promise.reject(new TypeError("fetch failed"))

describe("a call to the key server", () => {
  test("an answer goes through with no wait", async () => {
    const app = setup([ok])

    const response = await app.client.request("https://keys.local/v1/status")

    expect(response.status).toBe(200)
    expect(app.waits).toEqual([])
  })

  test("a request that never arrived is tried again after a short wait", async () => {
    const app = setup([fail, ok])

    const response = await app.client.request("https://keys.local/v1/status")

    expect(response.status).toBe(200)
    expect(app.waits).toEqual([500])
    expect(app.calls).toHaveLength(2)
  })

  test("two failures and then an answer wait 500 ms, then 1 s", async () => {
    const app = setup([fail, fail, ok])

    await app.client.request("https://keys.local/v1/status")

    expect(app.waits).toEqual([500, 1_000])
  })

  test("three failures stop and the error reaches the caller", async () => {
    const app = setup([fail])

    await expect(app.client.request("https://keys.local/v1/status")).rejects.toThrow("fetch failed")
    expect(app.calls).toHaveLength(3)
  })

  test("a 500 is retried, and given back after the waits", async () => {
    const app = setup([answer(503)])

    const response = await app.client.request("https://keys.local/v1/claim")

    expect(response.status).toBe(503)
    expect(app.waits).toEqual([500, 1_000])
  })

  test("a 400 is an answer: it is not tried again", async () => {
    const app = setup([answer(400)])

    const response = await app.client.request("https://keys.local/v1/activate")

    expect(response.status).toBe(400)
    expect(app.waits).toEqual([])
  })
})

describe("the breaker", () => {
  test("opens after five failures in a row", () => {
    let state = INITIAL_BREAKER

    for (let count = 0; count < BREAKER_FAILURES - 1; count++) state = breakerRecord(state, "failed", 0)

    expect(breakerOpen(state, 0)).toBe(false)
    state = breakerRecord(state, "failed", 0)
    expect(state.failures).toBe(BREAKER_FAILURES)
    expect(breakerOpen(state, 0)).toBe(true)
  })

  test("an answer closes it", () => {
    expect(breakerRecord({ failures: 7, openedAt: 0 }, "ok", 10)).toEqual(INITIAL_BREAKER)
  })

  test("an open breaker refuses the next call without touching the network", async () => {
    const app = setup([fail])

    for (let count = 0; count < BREAKER_FAILURES; count++) {
      await app.client.request("https://keys.local/v1/status").catch(() => undefined)
    }

    const before = app.calls.length
    expect(app.client.isOpen()).toBe(true)
    await expect(app.client.request("https://keys.local/v1/status")).rejects.toThrow()

    expect(app.calls).toHaveLength(before)
  })

  test("after the minute one call may try again, and a success closes it", async () => {
    let state: Parameters<typeof breakerOpen>[0] = { failures: BREAKER_FAILURES, openedAt: 0 }

    expect(breakerOpen(state, BREAKER_COOLDOWN_MS)).toBe(false)
    expect(breakerRecord(state, "ok", BREAKER_COOLDOWN_MS)).toEqual(INITIAL_BREAKER)
    state = breakerRecord(state, "failed", BREAKER_COOLDOWN_MS)
    expect(state.openedAt).toBe(BREAKER_COOLDOWN_MS)
  })

  test("the minute is the one the app promises", () => {
    expect(BREAKER_COOLDOWN_MS).toBe(60_000)
  })
})
