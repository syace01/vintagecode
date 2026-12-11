import { describe, expect, test } from "bun:test"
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

const env = (tables: Parameters<typeof makeDB>[0]) =>
  ({
    DB: makeDB(tables),
    LICENSE_PUBLIC_KEY: "public",
    LICENSE_KID: "vc-test",
    CF_VERSION_METADATA: { id: "build-1" },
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
