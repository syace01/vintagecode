// What the key-server client does with the three answers a bad day brings: a request that never comes back, a
// server that says it cannot work now, and a 200 whose body is not the JSON the caller expects.

import { describe, expect, test } from "bun:test"
import { createKeyServerClient, GateUnreachable, RETRY_WAITS_MS } from "./gate-net"

function harness(fetch: typeof globalThis.fetch) {
  const slept: number[] = []
  const calls: number[] = []
  let clock = 0

  const client = createKeyServerClient({
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push(calls.length + 1)

      return fetch(input, init)
    }) as typeof globalThis.fetch,
    now: () => clock,
    sleep: async (ms) => {
      slept.push(ms)
      clock += ms
    },
  })

  return { client, slept, calls }
}

const aborted = () => Promise.reject(Object.assign(new Error("the request was aborted"), { name: "AbortError" }))

describe("a request that never comes back", () => {
  test("a 30-second stall is tried three times, then given up on", async () => {
    // The caller aborts after its own 30 seconds; from here that is a rejection that took a long time.
    const slow = (async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))

      return aborted()
    }) as typeof globalThis.fetch
    const run = harness(slow)

    await expect(run.client.request("https://license.test/v1/claim")).rejects.toThrow("the request was aborted")
    expect(run.calls).toHaveLength(3)
    expect(run.slept).toEqual([...RETRY_WAITS_MS])
  })

  test("the stall counts against the breaker like any other failure", async () => {
    const run = harness(aborted as typeof globalThis.fetch)

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await run.client.request("https://license.test/v1/claim").catch(() => undefined)
    }

    expect(run.client.isOpen()).toBe(true)
  })
})

describe("a server that cannot work now", () => {
  test("a 500 is tried again, and the third one is handed back", async () => {
    const run = harness((async () => new Response("{}", { status: 500 })) as unknown as typeof globalThis.fetch)

    const response = await run.client.request("https://license.test/v1/activate")

    expect(response.status).toBe(500)
    expect(run.calls).toHaveLength(3)
    expect(run.client.state().failures).toBe(1)
  })

  test("a 500 that clears on the second try is answered normally", async () => {
    const answers = [500, 200]
    const run = harness((async () => {
      const status = answers.shift() ?? 200

      return new Response(JSON.stringify({ ok: true }), { status })
    }) as unknown as typeof globalThis.fetch)

    const response = await run.client.request("https://license.test/v1/activate")

    expect(response.status).toBe(200)
    expect(run.client.state().failures).toBe(0)
  })

  test("a 400 is an answer, not a failure: it is returned without a retry", async () => {
    const run = harness((async () => new Response("{}", { status: 400 })) as unknown as typeof globalThis.fetch)

    const response = await run.client.request("https://license.test/v1/activate")

    expect(response.status).toBe(400)
    expect(run.calls).toHaveLength(1)
    expect(run.slept).toEqual([])
  })
})

describe("a 200 whose body is not JSON", () => {
  test("the client hands it back untouched, and the caller's parse is the thing that fails", async () => {
    const run = harness((async () => new Response("not json at all", { status: 200 })) as unknown as typeof globalThis.fetch)

    const response = await run.client.request("https://license.test/v1/claim")

    expect(response.status).toBe(200)
    expect(run.calls).toHaveLength(1)
    await expect(response.json()).rejects.toThrow()
  })

  test("a body that is JSON but the wrong shape is the caller's check, not a retry", async () => {
    const run = harness((async () => new Response(JSON.stringify({ ready: "yes" }), { status: 200 })) as unknown as typeof globalThis.fetch)

    const body = (await (await run.client.request("https://license.test/v1/claim")).json()) as { ready: unknown }

    expect(body.ready).toBe("yes")
    expect(run.calls).toHaveLength(1)
  })

  test("an unreachable client throws its own error after the breaker opens, not a fetch error", async () => {
    const run = harness(aborted as typeof globalThis.fetch)

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await run.client.request("https://license.test/v1/claim").catch(() => undefined)
    }

    await expect(run.client.request("https://license.test/v1/claim")).rejects.toBeInstanceOf(GateUnreachable)
  })
})
