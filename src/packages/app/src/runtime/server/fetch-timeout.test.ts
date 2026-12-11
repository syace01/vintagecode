import { describe, expect, test } from "bun:test"
import { withTimeout } from "./fetch-timeout"

type Call = { url: string; signal: AbortSignal | null | undefined }

function fakeFetch() {
  const calls: Call[] = []
  const impl = ((input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), signal: init?.signal })
    return Promise.resolve(new Response("ok"))
  }) as typeof globalThis.fetch

  return { calls, impl }
}

describe("the request deadline", () => {
  test("a plain request gets a signal even when the caller gave none", async () => {
    const fake = fakeFetch()

    await withTimeout(fake.impl, 5_000)("http://127.0.0.1:40000/api/session")

    expect(fake.calls[0]?.signal).toBeInstanceOf(AbortSignal)
  })

  test("the deadline is the one asked for", async () => {
    const fake = fakeFetch()
    const before = Date.now()

    await withTimeout(fake.impl, 1_000)("http://127.0.0.1:40000/api/session")

    const signal = fake.calls[0]?.signal
    let abortedAt: number | undefined

    signal?.addEventListener("abort", () => (abortedAt = Date.now()))
    expect(signal?.aborted).toBe(false)
    await new Promise((resolve) => setTimeout(resolve, 1_100))
    expect(abortedAt).toBeGreaterThanOrEqual(before + 900)
  })

  test("a caller's own signal is kept, so a cancel does not become a timeout", async () => {
    const fake = fakeFetch()
    const controller = new AbortController()

    await withTimeout(fake.impl, 5_000)("http://127.0.0.1:40000/api/session", { signal: controller.signal })

    expect(fake.calls[0]?.signal).toBe(controller.signal)
  })

  test("an event stream keeps no deadline of its own", async () => {
    const fake = fakeFetch()
    const fetchWithTimeout = withTimeout(fake.impl, 5_000)

    await fetchWithTimeout("http://127.0.0.1:40000/api/event")
    await fetchWithTimeout("http://127.0.0.1:40000/api/global/event?x=1")
    await fetchWithTimeout("http://127.0.0.1:40000/api/pty/abc")

    expect(fake.calls.map((call) => call.signal)).toEqual([undefined, undefined, undefined])
  })

  test("a URL object and a Request are read for their address", async () => {
    const fake = fakeFetch()
    const fetchWithTimeout = withTimeout(fake.impl, 5_000)

    await fetchWithTimeout(new URL("http://127.0.0.1:40000/api/event"))
    await fetchWithTimeout(new Request("http://127.0.0.1:40000/api/session"))
    await fetchWithTimeout(new Request("http://127.0.0.1:40000/api/event"))

    expect(fake.calls[0]?.signal).toBeUndefined()
    expect(fake.calls[1]?.signal).toBeInstanceOf(AbortSignal)
    expect(fake.calls[2]?.signal).toBeUndefined()
  })
})
