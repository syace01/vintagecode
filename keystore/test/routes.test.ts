import { describe, expect, test } from "bun:test"
import { verifyLease } from "../../src/packages/desktop/src/renderer/license/verify"
import worker from "../src/index"

type Row = Record<string, any>

// A tiny in-memory stand-in for D1. It answers the queries the routes use and remembers writes, so a
// test can prove seat counting and the pending-key handshake without a database.
function makeDB(tables: { keys?: Row[]; gates?: Row[]; pending?: Row[]; devices?: Row[]; down?: boolean }) {
  const keys = tables.keys ?? []
  const gates = tables.gates ?? []
  const pending = tables.pending ?? []
  const devices = tables.devices ?? []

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
          if (query.includes("FROM keys")) return keys.find((row) => row.key === values[0]) ?? null
          if (query.includes("FROM gates")) return gates.find((row) => row.uid === values[0]) ?? null
          if (query.includes("FROM pending")) return pending.find((row) => row.uid === values[0]) ?? null
          return null
        },
        async all() {
          if (query.includes("FROM devices")) return { results: devices.filter((row) => row.key === values[0]) }
          return { results: [] }
        },
        async run() {
          if (query.includes("INSERT OR IGNORE INTO devices")) {
            const [key, hwid, first] = values
            if (!devices.some((row) => row.key === key && row.hwid === hwid)) devices.push({ key, hwid, first_seen: first })
          } else if (query.includes("DELETE FROM pending")) {
            const index = pending.findIndex((row) => row.uid === values[0])
            if (index >= 0) pending.splice(index, 1)
          } else if (query.includes("INSERT INTO keys")) {
            const [key, uid, hours, created, expires] = values
            keys.push({ key, uid, hours, created_at: created, expires_at: expires })
          } else if (query.includes("INSERT INTO gates")) {
            const [uid, checkpoints, at] = values
            const row = gates.find((entry) => entry.uid === uid)
            if (row) row.checkpoints = checkpoints
            else gates.push({ uid, checkpoints, updated_at: at })
          } else if (query.includes("INSERT INTO pending")) {
            const [uid, key, hours, created] = values
            const row = pending.find((entry) => entry.uid === uid)
            if (row) {
              row.key = key
              row.hours = hours
              row.created_at = created
            } else {
              pending.push({ uid, key, hours, created_at: created })
            }
          }

          return {}
        },
      }
      return statement
    },
  }
}

const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair
const PRIVATE_KEY = Buffer.from(new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey))).toString("base64")
const PUBLIC_KEY = Buffer.from(new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey))).toString("base64")

const env = (tables: Parameters<typeof makeDB>[0], extra: Record<string, unknown> = {}) =>
  ({
    DB: makeDB(tables),
    LICENSE_PRIVATE_KEY: PRIVATE_KEY,
    LICENSE_PUBLIC_KEY: PUBLIC_KEY,
    LICENSE_KID: "vc-test",
    CF_VERSION_METADATA: { id: "build-1" },
    ...extra,
  }) as never

const call = (path: string, tables: Parameters<typeof makeDB>[0], extra: Record<string, unknown> = {}) =>
  worker.fetch(new Request(`https://license.test${path}`), env(tables, extra))

const post = (path: string, body: unknown, tables: Parameters<typeof makeDB>[0], extra: Record<string, unknown> = {}) =>
  worker.fetch(
    new Request(`https://license.test${path}`, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }),
    env(tables, extra),
  )

const now = Date.UTC(2026, 11, 11)
const key = { key: "VC-AAAAA-BBBBB-CCCCC-DDDDD", uid: "vc-test", hours: 24, created_at: now, expires_at: now + 86_400_000 }

describe("health", () => {
  test("names the build, the uptime and the database", async () => {
    const body = await (await call("/health", { keys: [], gates: [] })).json()

    expect(body).toMatchObject({ ok: true, kid: "vc-test", version: "build-1", db: "up" })
  })

  test("a dead database is a 503, not a happy 200", async () => {
    const response = await call("/health", { down: true })

    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ ok: false, db: "down" })
  })

  test("uptime is a real number, never NaN or negative", async () => {
    const body = await (await call("/health", {})).json()

    expect(Number.isFinite(body.uptime)).toBe(true)
    expect(body.uptime).toBeGreaterThanOrEqual(0)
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
      await call("/v1/status?uid=vc-test", { gates: [{ uid: "vc-test", checkpoints: 1, updated_at: now }] }, { TIERS: "10,20" })
    ).json()

    expect(body).toMatchObject({ checkpoints: 1, hours: 10, nextHours: 20, tierMax: 2 })
  })

  test("the steps match the default tiers", async () => {
    const body = await (await call("/v1/status?uid=vc-nogate", {})).json()

    expect(body.steps).toEqual([24, 36, 42])
    expect(body.tierMax).toBe(3)
  })
})

describe("dry-run activation", () => {
  test("signs a one-minute lease for a test device and writes nothing", async () => {
    const response = await post("/v1/activate?dry=1", { key: "VC-AAAAA-BBBBB-CCCCC-DDDDD", hwid: "vc-0123456789abcdef" }, { keys: [key] })

    const body = await response.json()
    expect(body.dry).toBe(true)

    const checked = await verifyLease(body.lease, PUBLIC_KEY, { hwid: "dry-vc-0123456789abcdef" })
    expect(checked.ok).toBe(true)
    if (checked.ok) expect(checked.claims.plan).toBe("dry-60s")
  })
})

describe("small answers", () => {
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
      { hwid: "vc-0123456789" },
      { key: "VC-AAAAA-BBBBB-CCCCC-DDDDD" },
      { key: "VC-AAAAA-BBBBB-CCCCC-DDDDD", hwid: "a".repeat(129) },
    ]

    for (const body of bodies) {
      const response = await post("/v1/activate", body, { keys: [key] })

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

describe("activation and seats", () => {
  const hwid = "vc-0123456789abcdef"

  test("a key that expired yesterday is refused", async () => {
    const old = { ...key, expires_at: now - 86_400_000 }
    const response = await post("/v1/activate", { key: key.key, hwid }, { keys: [old] })

    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ error: "expired", code: "E-EXPIRED" })
  })

  test("a key nobody minted is refused", async () => {
    const response = await post("/v1/activate", { key: "VC-ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ", hwid }, { keys: [key] })

    expect(response.status).toBe(404)
    expect(await response.json()).toMatchObject({ error: "invalid_key", code: "E-INVALID_KEY" })
  })

  test("one key and one device use one seat, twice over", async () => {
    const devices: Row[] = []
    const first = await post("/v1/activate", { key: key.key, hwid }, { keys: [key], devices })
    const second = await post("/v1/activate", { key: key.key, hwid }, { keys: [key], devices })

    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(devices.length).toBe(1)
  })

  test("a fourth device is refused with no_seats", async () => {
    const devices: Row[] = [
      { key: key.key, hwid: "vc-1", first_seen: now },
      { key: key.key, hwid: "vc-2", first_seen: now },
      { key: key.key, hwid: "vc-3", first_seen: now },
    ]
    const response = await post("/v1/activate", { key: key.key, hwid: "vc-4" }, { keys: [key], devices })

    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ error: "no_seats", code: "E-NO_SEATS" })
    expect(devices.length).toBe(3)
  })

  test("claim keeps answering ready until activate clears the row", async () => {
    const pending: Row[] = [{ uid: key.uid, key: key.key, hours: 24, created_at: now }]
    const before = await call("/v1/claim?uid=vc-test", { keys: [key], gates: [{ uid: key.uid, checkpoints: 1, updated_at: now }], pending })

    expect(before.status).toBe(200)
    expect(await before.json()).toMatchObject({ ready: true, key: key.key })

    await post("/v1/activate", { key: key.key, hwid: "vc-0123456789abcdef" }, { keys: [key], pending })

    const after = await call("/v1/claim?uid=vc-test", { keys: [key], gates: [{ uid: key.uid, checkpoints: 1, updated_at: now }], pending })

    expect(after.status).toBe(202)
    expect(pending.length).toBe(0)
  })
})

describe("callback refusals", () => {
  test("a callback with no token answers 400 and mints nothing", async () => {
    const keys: Row[] = []
    const response = await call("/v1/gate/workink/callback?uid=vc-test123", { keys })

    expect(response.status).toBe(400)
    expect(keys.length).toBe(0)
  })

  test("a five-character uid is refused", async () => {
    const keys: Row[] = []
    const response = await call("/v1/gate/workink/callback?uid=vc-12&token=abc", { keys })

    expect(response.status).toBe(400)
    expect(keys.length).toBe(0)
  })

  test("the page never echoes the token back", async () => {
    const original = globalThis.fetch
    globalThis.fetch = (async () => new Response(JSON.stringify({ valid: false }), { status: 200 })) as typeof fetch
    const secret = "6a832411-1c64-44e3-acca-a24e3ba4e5fa"

    try {
      const response = await call(`/v1/gate/workink/callback?uid=vc-test123&token=${secret}`, { keys: [] })
      const page = await response.text()

      expect(response.status).toBe(400)
      expect(page.includes(secret)).toBe(false)
    } finally {
      globalThis.fetch = original
    }
  })
})

describe("content types", () => {
  test("every JSON route answers application/json", async () => {
    const paths = ["/health", "/version", "/v1/status?uid=vc-test", "/v1/claim?uid=vc-test", "/v1/key/VC-AAAAA-BBBBB-CCCCC-DDDDD"]

    for (const path of paths) {
      const response = await call(path, {})

      expect({ path, type: response.headers.get("content-type") }).toEqual({ path, type: "application/json" })
    }
  })
})

describe("errors and methods", () => {
  test("an unknown path is a coded 404", async () => {
    const response = await call("/v1/nope", {})

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: "not_found", code: "E-NOT_FOUND" })
  })

  test("a wrong method is a 405 that names the allowed one", async () => {
    const response = await post("/health", {}, {})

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
