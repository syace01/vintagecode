import { afterEach, describe, expect, test } from "bun:test"
import { consumeToken } from "../src/workink"

const realFetch = globalThis.fetch
const base = "https://work.ink"

type Reply = { status: number; body?: unknown }

// Stands in for Work.ink. The routes are told apart by path, not by call order, so a test can say
// "verify is 401 but isValid is happy" without caring which one the code reaches first.
function stub(replies: Record<string, Reply>) {
  const seen: string[] = []

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    const endpoint = url.includes("/token/verify/") ? "verify" : "isValid"

    seen.push(endpoint)

    const reply = replies[endpoint] ?? { status: 500 }

    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { "content-type": "application/json" },
    })
  }) as typeof fetch

  return seen
}

afterEach(() => {
  globalThis.fetch = realFetch
})

describe("work.ink token check", () => {
  test("a working key uses the strict check and keeps the link identity", async () => {
    const seen = stub({ verify: { status: 200, body: { valid: true, info: { linkId: 42, byIp: "1.2.3.4" } } } })

    const result = await consumeToken(base, "tok", "key")

    expect(result).toEqual({ ok: true, info: { linkId: 42, byIp: "1.2.3.4" }, degraded: false })
    expect(seen).toEqual(["verify"])
  })

  test("a rejected key falls back to the public check instead of failing the gate", async () => {
    const seen = stub({ verify: { status: 401, body: { error: true } }, isValid: { status: 200, body: { valid: true } } })

    const result = await consumeToken(base, "tok", "stale")

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.degraded).toBe(true)
    expect(seen).toEqual(["verify", "isValid"])
  })

  test("a 403 is the key talking, not the visitor, so it falls back too", async () => {
    const seen = stub({ verify: { status: 403, body: { error: true } }, isValid: { status: 200, body: { valid: true } } })

    const result = await consumeToken(base, "tok", "wrong-account")

    expect(result.ok).toBe(true)
    expect(seen).toEqual(["verify", "isValid"])
  })

  test("a token the gate never issued is refused, and nothing is minted", async () => {
    stub({ verify: { status: 200, body: { valid: false } } })

    expect(await consumeToken(base, "tok", "key")).toEqual({ ok: false, reason: "token" })
  })

  test("work.ink being down is unavailable, not an invalid token", async () => {
    stub({ verify: { status: 500 } })

    expect(await consumeToken(base, "tok", "key")).toEqual({ ok: false, reason: "unavailable" })
  })

  test("with no key configured it goes straight to the public check", async () => {
    const seen = stub({ isValid: { status: 200, body: { valid: true } } })

    const result = await consumeToken(base, "tok")

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.degraded).toBe(false)
    expect(seen).toEqual(["isValid"])
  })
})
