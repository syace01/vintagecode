import { describe, expect, test } from "bun:test"
import { verifyLease } from "../../src/packages/desktop/src/renderer/license/verify"
import worker from "../src/index"

type Row = Record<string, unknown>

// A tiny stand-in for D1: it answers the three queries the two routes use and nothing else, so a
// test proves the route logic without a database.
function makeDB(tables: { keys?: Row[]; gates?: Row[]; down?: boolean }) {
  return {
    prepare(query: string) {
      let values: unknown[] = []
      const statement = {
        bind(...next: unknown[]) {
          values = next
          return statement
        },
        async first() {
          if (tables.down) throw new Error("d1 down")
          if (query.includes("SELECT 1")) return { ok: 1 }
          if (query.includes("FROM keys")) return tables.keys?.find((row) => row.key === values[0]) ?? null
          if (query.includes("FROM gates")) return tables.gates?.find((row) => row.uid === values[0]) ?? null
          return null
        },
        async run() {
          return {}
        },
        async all() {
          return { results: [] }
        },
      }
      return statement
    },
  }
}

const env = (tables: Parameters<typeof makeDB>[0], extra: Record<string, unknown> = {}) =>
  ({
    DB: makeDB(tables),
    LICENSE_PUBLIC_KEY: "public",
    LICENSE_KID: "vc-test",
    CF_VERSION_METADATA: { id: "build-1" },
    ...extra,
  }) as never

const call = (path: string, tables: Parameters<typeof makeDB>[0]) =>
  worker.fetch(new Request(`https://license.test${path}`), env(tables))

const now = Date.UTC(2026, 11, 11)
const key = { key: "VC-AAAAA-BBBBB-CCCCC-DDDDD", uid: "vc-test", hours: 24, created_at: now, expires_at: now + 86_400_000 }

describe("health", () => {
  test("names the build, the uptime and the database", async () => {
    const body = await (await call("/health", { keys: [], gates: [] })).json()

    expect(body).toMatchObject({ ok: true, kid: "vc-test", version: "build-1", db: "up" })
    expect(body.uptime).toBeGreaterThanOrEqual(0)
  })

  test("a dead database is a 503, not a happy 200", async () => {
    const response = await call("/health", { down: true })

    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ ok: false, db: "down" })
  })
})

describe("version and status", () => {
  test("/version names the running build", async () => {
    const body = await (await call("/version", {})).json()

    expect(body).toEqual({ name: "vintagecode-license", version: "build-1" })
  })

  test("/v1/status is the ladder for a device", async () => {
    const body = await (await call("/v1/status?uid=vc-test", { gates: [{ uid: "vc-test", checkpoints: 2, updated_at: now }] })).json()

    expect(body).toMatchObject({ checkpoints: 2, hours: 36, nextHours: 42 })
  })

  test("the ladder comes from the environment when it is set", async () => {
    const body = await (
      await worker.fetch(
        new Request("https://license.test/v1/status?uid=vc-test"),
        env({ gates: [{ uid: "vc-test", checkpoints: 1, updated_at: now }] }, { TIERS: "10,20" }),
      )
    ).json()

    expect(body).toMatchObject({ checkpoints: 1, hours: 10, nextHours: 20, tierMax: 2 })
  })
})

describe("dry-run activation", () => {
  test("signs a one-minute lease for a test device and writes nothing", async () => {
    const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair
    const privateKey = Buffer.from(new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey))).toString("base64")
    const publicKey = Buffer.from(new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey))).toString("base64")

    const response = await worker.fetch(
      new Request("https://license.test/v1/activate?dry=1", {
        method: "POST",
        body: JSON.stringify({ key: "VC-AAAAA-BBBBB-CCCCC-DDDDD", hwid: "vc-0123456789abcdef" }),
      }),
      env({}, { LICENSE_PRIVATE_KEY: privateKey, LICENSE_PUBLIC_KEY: publicKey }),
    )

    const body = await response.json()
    expect(body.dry).toBe(true)

    const checked = await verifyLease(body.lease, publicKey, { hwid: "dry-vc-0123456789abcdef" })
    expect(checked.ok).toBe(true)
    if (checked.ok) expect(checked.claims.plan).toBe("dry-60s")
  })
})

describe("small answers", () => {
  const key = { key: "VC-AAAAA-BBBBB-CCCCC-DDDDD", uid: "vc-test", hours: 24, created_at: now, expires_at: now + 86_400_000 }

  test("a device with no gate starts the ladder at zero", async () => {
    const body = await (await call("/v1/status?uid=vc-nogate", { gates: [] })).json()

    expect(body).toMatchObject({ checkpoints: 0, hours: 0, nextHours: 24 })
  })

  test("a short uid and a long uid are both 400", async () => {
    for (const uid of ["abc", "a".repeat(129)]) {
      const response = await call(`/v1/status?uid=${uid}`, {})

      expect(response.status).toBe(400)
      expect(await response.json()).toMatchObject({ error: "bad_request", code: "E-BAD_REQUEST" })
    }
  })

  test("claim with nothing pending is a 202 with the ladder", async () => {
    const response = await call("/v1/claim?uid=vc-test", { gates: [] })

    expect(response.status).toBe(202)
    expect(await response.json()).toMatchObject({ checkpoints: 0, nextHours: 24 })
  })

  test("activate with a missing or oversized field is 400", async () => {
    const bodies = [
      JSON.stringify({ hwid: "vc-0123456789" }),
      JSON.stringify({ key: "VC-AAAAA-BBBBB-CCCCC-DDDDD" }),
      JSON.stringify({ key: "VC-AAAAA-BBBBB-CCCCC-DDDDD", hwid: "a".repeat(129) }),
    ]

    for (const body of bodies) {
      const response = await worker.fetch(
        new Request("https://license.test/v1/activate", { method: "POST", body }),
        env({ keys: [key] }),
      )

      expect(response.status).toBe(400)
      expect(await response.json()).toMatchObject({ code: "E-BAD_REQUEST" })
    }
  })

  test("the key lookup accepts lower case", async () => {
    const response = await call("/v1/key/vc-aaaaa-bbbbb-ccccc-ddddd", { keys: [key] })

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ found: true, live: true })
  })
})

describe("errors and methods", () => {
  test("an unknown path is a coded 404", async () => {
    const response = await call("/v1/nope", {})

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: "not_found", code: "E-NOT_FOUND" })
  })

  test("a wrong method is a 405 that names the allowed one", async () => {
    const response = await worker.fetch(new Request("https://license.test/health", { method: "POST" }), env({}))

    expect(response.status).toBe(405)
    expect(response.headers.get("allow")).toBe("GET")
    expect(await response.json()).toEqual({ error: "method_not_allowed", code: "E-METHOD_NOT_ALLOWED" })
  })

  test("every route answers a CORS preflight", async () => {
    const paths = [
      "/health",
      "/version",
      "/v1/status",
      "/v1/gate/workink/start",
      "/v1/gate/workink/callback",
      "/v1/gate/workink/status",
      "/v1/claim",
      "/v1/activate",
      "/v1/key/VC-AAAAA-BBBBB-CCCCC-DDDDD",
    ]

    for (const path of paths) {
      const response = await worker.fetch(new Request(`https://license.test${path}`, { method: "OPTIONS" }), env({}))

      expect({ path, status: response.status }).toEqual({ path, status: 204 })
      expect(response.headers.get("access-control-allow-origin")).toBe("*")
    }
  })
})

describe("key lookup", () => {
  test("a live key reports its end time and ladder step", async () => {
    const body = await (
      await call("/v1/key/VC-AAAAA-BBBBB-CCCCC-DDDDD", { keys: [key], gates: [{ uid: "vc-test", checkpoints: 2, updated_at: now }] })
    ).json()

    expect(body).toMatchObject({ found: true, live: true, hours: 24, ends_at: key.expires_at })
    expect(body.ladder).toMatchObject({ checkpoints: 2, hours: 36, nextHours: 42 })
  })

  test("a key nobody minted is a 404", async () => {
    const response = await call("/v1/key/VC-ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ", { keys: [key] })

    expect(response.status).toBe(404)
    expect(await response.json()).toMatchObject({ found: false, error: "invalid_key" })
  })
})
