import { describe, expect, test } from "bun:test"
import worker from "../src/index"

/**
 * Step one of the plan for a leaked signing key: turn the signer off. One secret, set in Cloudflare, and every route
 * answers 503 except the health check. Nothing already issued is deleted, so the steps after this one can look at what
 * happened.
 */
function env(extra: Record<string, unknown> = {}) {
  return {
    DB: {
      prepare: () => ({
        bind() {
          return this
        },
        first: async () => ({ ok: 1 }),
        run: async () => ({ meta: { changes: 0 } }),
        all: async () => ({ results: [] }),
      }),
    },
    LICENSE_PRIVATE_KEY: "unused",
    LICENSE_PUBLIC_KEY: "unused",
    LICENSE_KID: "unused",
    WORKINK_LINK: "unused",
    WORKINK_API_BASE: "https://work.ink",
    PUBLIC_BASE_URL: "https://license.test",
    KEY_DEVICE_LIMIT: "3",
    KEY_DAYS: "7",
    ...extra,
  } as never
}

function call(path: string, init: RequestInit = {}, extra: Record<string, unknown> = {}) {
  return worker.fetch(new Request(`https://license.test${path}`, init), env(extra))
}

const PATHS: Array<[string, string]> = [
  ["/version", "GET"],
  ["/v1/status", "GET"],
  ["/v1/gate/workink/start", "GET"],
  ["/v1/claim", "GET"],
  ["/v1/activate", "POST"],
  ["/v1/key/VC-AAAAA-BBBBB-CCCCC-DDDDD", "GET"],
]

describe("the kill switch", () => {
  test("nothing is off while the secret is unset", async () => {
    const response = await call("/version")

    expect(response.status).toBe(200)
  })

  for (const value of ["1", "on", "true", "TRUE", " 1 "]) {
    test(`every route is off when the secret is ${JSON.stringify(value)}`, async () => {
      for (const [path, method] of PATHS) {
        const response = await call(path, { method }, { KILL_SWITCH: value })

        expect({ path, status: response.status }).toEqual({ path, status: 503 })
        expect(await response.json()).toMatchObject({ error: "disabled", code: "E-DISABLED" })
      }
    })
  }

  test("the signer mints nothing while the switch is on", async () => {
    const response = await call(
      "/v1/activate",
      { method: "POST", body: JSON.stringify({ key: "VC-AAAAA-BBBBB-CCCCC-DDDDD", hwid: `vc-${"a".repeat(32)}` }) },
      { KILL_SWITCH: "on" },
    )

    expect(response.status).toBe(503)
    expect(await response.text()).not.toContain("lease")
  })

  test("the health check stays up, so the owner can see the switch took effect", async () => {
    const response = await call("/health", {}, { KILL_SWITCH: "on" })

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ ok: true })
  })

  test("a value that is not the switch leaves the worker on", async () => {
    for (const value of ["", "0", "off", "false", "yes"]) {
      const response = await call("/version", {}, { KILL_SWITCH: value })

      expect({ value, status: response.status }).toEqual({ value, status: 200 })
    }
  })
})
