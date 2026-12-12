import { afterEach, describe, expect, test } from "bun:test"
import { verifyLease } from "../../src/packages/desktop/src/renderer/license/verify"
import worker from "../src/index"
import { keyId } from "../src/keyid"

type Row = Record<string, any>

// A tiny in-memory stand-in for D1. It answers the queries the routes use and remembers writes, so a
// test can prove seat counting and the pending-key handshake without a database.
function makeDB(tables: {
  keys?: Row[]
  gates?: Row[]
  pending?: Row[]
  devices?: Row[]
  throttle?: Row[]
  revoked?: Row[]
  down?: boolean
}) {
  const keys = tables.keys ?? []
  const gates = tables.gates ?? []
  const pending = tables.pending ?? []
  const devices = tables.devices ?? []
  // Written back onto `tables`, so a test can read the rows the worker wrote without passing the
  // array in itself.
  const revoked = (tables.revoked ??= [])
  const throttle = tables.throttle ?? []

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
          // The limiter bumps and reads in one statement, so this answers a write, not a read.
          if (query.includes("INTO throttle")) {
            const [bucket, window] = values as [string, number]
            const row = throttle.find((entry) => entry.bucket === bucket && entry.window === window)
            if (row) {
              row.count += 1
              return { count: row.count }
            }
            throttle.push({ bucket, window, count: 1 })
            return { count: 1 }
          }
          if (query.includes("SELECT 1")) return { ok: 1 }
          if (query.includes("FROM keys")) {
            if (query.includes("ORDER BY created_at DESC")) {
              const owned = keys.filter((row) => row.uid === values[0]).sort((a, b) => b.created_at - a.created_at)
              return owned[0] ?? null
            }
            return keys.find((row) => row.key === values[0]) ?? null
          }
          if (query.includes("FROM gates")) return gates.find((row) => row.uid === values[0]) ?? null
          if (query.includes("FROM pending")) return pending.find((row) => row.uid === values[0]) ?? null
          if (query.includes("FROM revoked")) return revoked.find((row) => row.key_id === values[0]) ?? null
          return null
        },
        async all() {
          if (tables.down) throw new Error("d1 down")
          if (query.includes("FROM devices")) return { results: devices.filter((row) => row.key === values[0]) }
          // The weekly count reads one column only, so the stand-in answers in the same shape.
          if (query.includes("FROM keys")) return { results: keys.map((row) => ({ created_at: row.created_at })) }
          return { results: [] }
        },
        async run() {
          if (query.includes("INSERT OR IGNORE INTO devices")) {
            const [key, hwid, first, limitKey, limit] = values
            const count = devices.filter((row) => row.key === key).length
            const room = limit === undefined ? true : count < Number(limit)

            if (room && !devices.some((row) => row.key === key && row.hwid === hwid)) {
              devices.push({ key, hwid, first_seen: first })
              return { meta: { changes: 1 } }
            }

            return { meta: { changes: 0 } }
          }

          if (query.includes("reset_at")) {
            // The clear names one value (the uid); the stamp names two (the time, then the uid).
            if (query.includes("reset_at = NULL")) {
              const row = gates.find((entry) => entry.uid === values[0])
              if (row) row.reset_at = null

              return { meta: { changes: row ? 1 : 0 } }
            }

            const [at, uid] = values
            const row = gates.find((entry) => entry.uid === uid)
            // `AND reset_at IS NULL` is part of the statement, so an existing stamp stays where it was.
            const free = !query.includes("IS NULL") || row?.reset_at === null || row?.reset_at === undefined

            if (row && free) {
              row.reset_at = at
              return { meta: { changes: 1 } }
            }

            return { meta: { changes: 0 } }
          }

          if (query.includes("INSERT INTO revoked")) {
            const [id, at, reason] = values
            const row = revoked.find((entry) => entry.key_id === id)
            if (row) {
              row.revoked_at = at
              row.reason = reason
            } else {
              revoked.push({ key_id: id, revoked_at: at, reason })
            }

            return { meta: { changes: 1 } }
          }

          if (query.includes("DELETE FROM devices")) {
            const [key, hwid] = values
            const before = devices.length
            let i = devices.length
            while (i--) {
              if (devices[i].key === key && devices[i].hwid === hwid) devices.splice(i, 1)
            }
            return { meta: { changes: before - devices.length } }
          }

          if (query.includes("DELETE FROM pending")) {
            const index = pending.findIndex((row) => row.uid === values[0])
            if (index >= 0) pending.splice(index, 1)
          } else if (query.includes("DELETE FROM throttle")) {
            // The sweep runs unawaited; drop every row from an older window.
            let i = throttle.length
            while (i--) {
              if (throttle[i].window < values[0]) throttle.splice(i, 1)
            }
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

const post = (
  path: string,
  body: unknown,
  tables: Parameters<typeof makeDB>[0],
  extra: Record<string, unknown> = {},
  headers: Record<string, string> = {},
) =>
  worker.fetch(
    new Request(`https://license.test${path}`, {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers,
    }),
    env(tables, extra),
  )

// From the real clock, not a date written down here: a fixed date turns every case that reads a live key into a
// time bomb, and the suite starts failing a day later for no reason. The rows are still built relative to each other.
const now = Date.now()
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

  test("names the token check in use, so a deploy that lost its key is visible", async () => {
    const keyless = await (await call("/health", {})).json()
    const keyed = await (await call("/health", {}, { WORKINK_API_KEY: "some-key" })).json()

    expect({ keyless: keyless.gate, keyed: keyed.gate }).toEqual({ keyless: "isValid", keyed: "verify" })
  })

  test("reports the gate return path, and never a trailing slash", async () => {
    const body = await (await call("/health", {}, { PUBLIC_BASE_URL: "https://license.test/" })).json()

    expect(body.base).toBe("https://license.test")
  })

  test("an unset return path is an empty string, not undefined", async () => {
    const body = await (await call("/health", {})).json()

    // The gate builds `${base}/v1/gate/workink/callback`, so `undefined` there is the string
    // "undefined" in a URL a customer gets sent to.
    expect(body.base).toBe("")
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

  // The gate screen renders this, so a device that ran out must not be told it is still at the top
  // tier: /v1/gate/workink/callback pays a fresh first tier once the last key has expired.
  test("an expired last key resets the ladder the screen shows", async () => {
    const ran = { ...key, key: "VC-AAAAA-BBBBB-CCCCC-EEEEE", created_at: now - 90 * 86_400_000, expires_at: now - 1 }
    const body = await (
      await call("/v1/status?uid=vc-test", { gates: [{ uid: "vc-test", checkpoints: 3, updated_at: now }], keys: [ran] })
    ).json()

    expect(body).toMatchObject({ checkpoints: 0, hours: 0, nextHours: 24 })
  })

  test("a live key keeps the ladder where the gate left it", async () => {
    const live = { ...key, created_at: now - 3_600_000, expires_at: Date.now() + 3_600_000 }
    const body = await (
      await call("/v1/status?uid=vc-test", { gates: [{ uid: "vc-test", checkpoints: 3, updated_at: now }], keys: [live] })
    ).json()

    expect(body).toMatchObject({ checkpoints: 3, hours: 42, nextHours: 0 })
  })

  test("the steps match the default tiers", async () => {
    const body = await (await call("/v1/status?uid=vc-nogate", {})).json()

    expect(body.steps).toEqual([24, 36, 42])
    expect(body.tierMax).toBe(3)
  })
})

describe("dry-run activation", () => {
  test("signs a one-minute lease for a test device and writes nothing", async () => {
    const response = await post(
      "/v1/activate?dry=1",
      { key: "VC-AAAAA-BBBBB-CCCCC-DDDDD", hwid: "vc-0123456789abcdef0123456789abcdef" },
      { keys: [key] },
      { DRY_TOKEN: "test-dry" },
      { "x-dry-token": "test-dry" },
    )

    expect(response.status).toBe(200)

    const body = await response.json()
    expect(body.dry).toBe(true)

    const checked = await verifyLease(body.lease, PUBLIC_KEY, { hwid: "dry-vc-0123456789abcdef0123456789abcdef" })
    expect(checked.ok).toBe(true)
    // The dry lease carries the key id too, so a deploy check exercises the same payload.
    if (checked.ok) expect(checked.claims.keyId).toMatch(/^[a-f0-9]{16}$/)
    if (checked.ok) expect(checked.claims.plan).toBe("dry-60s")
  })

  test("a token in the query string is ignored, because a URL ends up in logs", async () => {
    const response = await post(
      "/v1/activate?dry=1&token=test-dry",
      { key: "VC-AAAAA-BBBBB-CCCCC-DDDDD", hwid: "vc-0123456789abcdef0123456789abcdef" },
      { keys: [key] },
      { DRY_TOKEN: "test-dry" },
    )

    expect(response.status).toBe(404)
    expect(await response.json()).toMatchObject({ error: "not_found" })
  })

  test("without the deploy token the route does not exist", async () => {
    for (const headers of [{}, { "x-dry-token": "wrong" }]) {
      const response = await post(
        "/v1/activate?dry=1",
        { key: "VC-AAAAA-BBBBB-CCCCC-DDDDD", hwid: "vc-0123456789abcdef0123456789abcdef" },
        { keys: [key] },
        { DRY_TOKEN: "test-dry" },
        headers,
      )

      expect(response.status).toBe(404)
      expect(await response.json()).toMatchObject({ error: "not_found" })
    }

    // A deploy without the secret configured keeps the oracle closed, not open.
    const unset = await post(
      "/v1/activate?dry=1",
      { key: "VC-AAAAA-BBBBB-CCCCC-DDDDD", hwid: "vc-0123456789abcdef0123456789abcdef" },
      { keys: [key] },
    )

    expect(unset.status).toBe(404)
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

  test("a body that fails the checks never reaches the signer", async () => {
    // With no usable private key, anything that does reach the signer answers 500. Every malformed
    // body below is a 400, so each one was refused before a lease was signed.
    const broken = { LICENSE_PRIVATE_KEY: "" }
    const bodies: unknown[] = [
      "not json",
      "{}",
      { key: 123 },
      { key: key.key },
      { key: key.key, hwid: "vc-1" },
      { key: key.key, hwid: 42 },
    ]

    for (const body of bodies) {
      const tables: Parameters<typeof makeDB>[0] = { keys: [key], devices: [] }
      const response = await post("/v1/activate", body, tables, broken)

      expect({ body, status: response.status }).toEqual({ body, status: 400 })
      expect(await response.json()).not.toHaveProperty("lease")
      expect(tables.devices).toHaveLength(0)
    }

    // The control: a well-formed body in the same broken run does reach the signer, so the case above
    // proves an order and not a coincidence.
    const control = await post(
      "/v1/activate",
      { key: key.key, hwid: `vc-${"a".repeat(32)}` },
      { keys: [key], devices: [] },
      broken,
    )

    expect(control.status).toBe(500)
  })

  test("the key lookup accepts lower case", async () => {
    const response = await call("/v1/key/vc-aaaaa-bbbbb-ccccc-ddddd", { keys: [key] })

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ found: true, live: true })
  })
})

describe("activation and seats", () => {
  const hwid = "vc-0123456789abcdef0123456789abcdef"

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

  test("a lease names the key it was minted for, as a short id and never the key", async () => {
    const devices: Row[] = []
    const claimsOf = (lease: string) =>
      JSON.parse(Buffer.from(lease.split(".")[0]!, "base64url").toString()) as Record<string, unknown>

    const first = claimsOf((await (await post("/v1/activate", { key: key.key, hwid }, { keys: [key], devices })).json()).lease)
    const again = claimsOf((await (await post("/v1/activate", { key: key.key, hwid }, { keys: [key], devices })).json()).lease)

    const other = { ...key, key: "VC-BBBBB-CCCCC-DDDDD-EEEEE" }
    const second = claimsOf((await (await post("/v1/activate", { key: other.key, hwid }, { keys: [other], devices })).json()).lease)

    expect(first.keyId).toMatch(/^[a-f0-9]{16}$/)
    // Same key, same id; another key, another id.
    expect(again.keyId).toBe(first.keyId)
    expect(second.keyId).not.toBe(first.keyId)
    // The key itself never rides in the payload.
    expect(JSON.stringify(first)).not.toContain(key.key)
  })

  test("one key and one device use one seat, twice over", async () => {
    const devices: Row[] = []
    const first = await post("/v1/activate", { key: key.key, hwid }, { keys: [key], devices })
    const second = await post("/v1/activate", { key: key.key, hwid }, { keys: [key], devices })

    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(devices.length).toBe(1)
  })

  test("a device id that is not 35 characters is refused with E-DEVICE and spends no seat", async () => {
    const devices: Row[] = []
    const bodies = [
      { key: key.key, hwid: "vc-0123456789abcdef" },
      { key: key.key, hwid: "vc-0123456789abcdef0123456789abcde" },
      { key: key.key, hwid: "vc-0123456789abcdef0123456789abcdefg" },
      { key: key.key, hwid: "0123456789abcdef0123456789abcdef" },
    ]

    for (const body of bodies) {
      const response = await post("/v1/activate", body, { keys: [key], devices })

      expect({ hwid: body.hwid, status: response.status }).toEqual({ hwid: body.hwid, status: 400 })
      expect(await response.json()).toMatchObject({ error: "device", code: "E-DEVICE" })
    }

    // A refused id leaves no row behind, so it cannot hold a seat against the real device.
    expect(devices).toHaveLength(0)
  })

  test("a fourth device is refused with no_seats", async () => {
    const devices: Row[] = [
      { key: key.key, hwid: `vc-${"1".repeat(32)}`, first_seen: now },
      { key: key.key, hwid: `vc-${"2".repeat(32)}`, first_seen: now },
      { key: key.key, hwid: `vc-${"3".repeat(32)}`, first_seen: now },
    ]
    const response = await post("/v1/activate", { key: key.key, hwid: `vc-${"4".repeat(32)}` }, { keys: [key], devices })

    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ error: "no_seats", code: "E-NO_SEATS" })
    expect(devices.length).toBe(3)
  })

  test("claim keeps answering ready until activate clears the row", async () => {
    const pending: Row[] = [{ uid: key.uid, key: key.key, hours: 24, created_at: now }]
    const before = await call("/v1/claim?uid=vc-test", { keys: [key], gates: [{ uid: key.uid, checkpoints: 1, updated_at: now }], pending })

    expect(before.status).toBe(200)
    expect(await before.json()).toMatchObject({ ready: true, key: key.key })

    await post("/v1/activate", { key: key.key, hwid: "vc-0123456789abcdef0123456789abcdef" }, { keys: [key], pending })

    const after = await call("/v1/claim?uid=vc-test", { keys: [key], gates: [{ uid: key.uid, checkpoints: 1, updated_at: now }], pending })

    expect(after.status).toBe(202)
    expect(pending.length).toBe(0)
  })

  // The seat is decided by one statement (`INSERT ... SELECT ... WHERE COUNT < limit`), so two activations that
  // arrive together cannot both read "room" and both insert. This fake database runs them one after the other, so
  // what these cases pin is the branch and the count — D1's own atomicity is the part a fake cannot show.
  test("two activations that arrive together take one seat, not two", async () => {
    const devices: Row[] = [
      { key: key.key, hwid: `vc-${"1".repeat(32)}`, first_seen: now },
      { key: key.key, hwid: `vc-${"2".repeat(32)}`, first_seen: now },
    ]
    const answers = await Promise.all([
      post("/v1/activate", { key: key.key, hwid: `vc-${"a".repeat(32)}` }, { keys: [key], devices }),
      post("/v1/activate", { key: key.key, hwid: `vc-${"b".repeat(32)}` }, { keys: [key], devices }),
    ])

    expect(answers.map((response) => response.status).sort()).toEqual([200, 403])
    expect(devices).toHaveLength(3)
  })

  test("ten activations that arrive together leave a full key full, never over it", async () => {
    const devices: Row[] = []
    const answers = await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        post("/v1/activate", { key: key.key, hwid: `vc-${String(index).repeat(32)}`.slice(0, 35) }, { keys: [key], devices }),
      ),
    )
    const granted = answers.filter((response) => response.status === 200).length

    expect(granted).toBe(3)
    expect(devices).toHaveLength(3)
    expect(answers.filter((response) => response.status === 403)).toHaveLength(7)
  })

  test("the same device twice in one moment takes one seat", async () => {
    const devices: Row[] = []
    const hwid = "vc-0123456789abcdef0123456789abcdef"
    const answers = await Promise.all([
      post("/v1/activate", { key: key.key, hwid }, { keys: [key], devices }),
      post("/v1/activate", { key: key.key, hwid }, { keys: [key], devices }),
    ])

    expect(answers.map((response) => response.status)).toEqual([200, 200])
    expect(devices).toHaveLength(1)
  })
})

describe("ladder reset stamp", () => {
  const spent = { ...key, created_at: now - 90 * 86_400_000, expires_at: now - 1 }

  test("an expired last key writes the reset time on the row and names it in decode", async () => {
    const tables: Parameters<typeof makeDB>[0] = {
      keys: [spent],
      gates: [{ uid: "vc-test", checkpoints: 3, updated_at: now }],
    }

    const body = await (await call("/v1/status?uid=vc-test", tables)).json()

    expect(body).toMatchObject({ checkpoints: 0, resetAt: spent.expires_at })
    expect(tables.gates?.[0]?.reset_at).toBe(spent.expires_at)
  })

  test("a second poll keeps the first stamp instead of moving it", async () => {
    const tables: Parameters<typeof makeDB>[0] = {
      keys: [spent],
      gates: [{ uid: "vc-test", checkpoints: 3, updated_at: now, reset_at: spent.expires_at - 12_345 }],
    }

    const body = await (await call("/v1/status?uid=vc-test", tables)).json()

    expect(body.resetAt).toBe(spent.expires_at - 12_345)
    expect(tables.gates?.[0]?.reset_at).toBe(spent.expires_at - 12_345)
  })

  test("an expired key with no gate row still names the reset time and writes nothing", async () => {
    // There is no row to stamp, so the answer carries the time that would have been stored and the
    // table stays empty rather than growing a row for a device that never finished a gate.
    const tables: Parameters<typeof makeDB>[0] = { keys: [spent], gates: [] }
    const body = await (await call("/v1/status?uid=vc-test", tables)).json()

    expect(body).toMatchObject({ checkpoints: 0, resetAt: spent.expires_at })
    expect(tables.gates).toHaveLength(0)
  })

  test("a live key reports no reset time", async () => {
    const live = { ...key, created_at: now - 3_600_000, expires_at: now + 3_600_000 }
    const tables: Parameters<typeof makeDB>[0] = {
      keys: [live],
      gates: [{ uid: "vc-test", checkpoints: 2, updated_at: now }],
    }

    const body = await (await call("/v1/status?uid=vc-test", tables)).json()

    expect(body).toMatchObject({ checkpoints: 2, resetAt: null })
  })

  test("a finished gate clears the old stamp", async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ valid: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as typeof fetch

    const tables: Parameters<typeof makeDB>[0] = {
      keys: [] as Row[],
      gates: [{ uid: "vc-device-1", checkpoints: 0, updated_at: now, reset_at: now - 1 }],
      pending: [] as Row[],
    }

    const response = await call("/v1/gate/workink/callback?uid=vc-device-1&token=fresh", tables)

    expect(response.status).toBe(200)
    expect(tables.gates?.[0]?.reset_at).toBeNull()
  })
})

describe("seat list", () => {
  const older = { key: key.key, hwid: `vc-${"1".repeat(32)}`, first_seen: now - 5_000 }
  const newer = { key: key.key, hwid: `vc-${"2".repeat(32)}`, first_seen: now - 1_000 }
  const other = { key: "VC-ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ", hwid: `vc-${"3".repeat(32)}`, first_seen: now }

  test("names the seats oldest first, with the limit in force", async () => {
    // Given out of order on purpose: the answer must not depend on the row order.
    const response = await call(`/v1/key/${key.key}/devices`, { keys: [key], devices: [newer, older, other] })

    expect(response.status).toBe(200)

    const body = await response.json()
    expect(body).toMatchObject({ key: key.key, limit: 3 })
    expect(body.devices.map((row: { hwid: string }) => row.hwid)).toEqual([older.hwid, newer.hwid])
  })

  test("a lower-case key finds its seats", async () => {
    const response = await call(`/v1/key/${key.key.toLowerCase()}/devices`, { keys: [key], devices: [older] })

    expect(response.status).toBe(200)
    expect((await response.json()).devices).toHaveLength(1)
  })

  test("a key nobody minted is a 404", async () => {
    const response = await call("/v1/key/VC-ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ/devices", { keys: [key], devices: [older] })

    expect(response.status).toBe(404)
    expect(await response.json()).toMatchObject({ error: "invalid_key", code: "E-INVALID_KEY" })
  })

  test("the reported limit is the one activate enforces, even with a mistyped setting", async () => {
    const listed = await call(`/v1/key/${key.key}/devices`, { keys: [key], devices: [] }, { KEY_DEVICE_LIMIT: "abc" })
    expect(await listed.json()).toMatchObject({ limit: 3 })

    const raised = await call(`/v1/key/${key.key}/devices`, { keys: [key], devices: [] }, { KEY_DEVICE_LIMIT: "5" })
    expect(await raised.json()).toMatchObject({ limit: 5 })

    // The same bad setting must not refuse every device: three seats still work, the fourth does not.
    const devices: Row[] = []

    for (let seat = 1; seat <= 3; seat += 1) {
      const response = await post(
        "/v1/activate",
        { key: key.key, hwid: `vc-${"a".repeat(31)}${seat}` },
        { keys: [key], devices },
        { KEY_DEVICE_LIMIT: "abc" },
      )

      expect({ seat, status: response.status }).toEqual({ seat, status: 200 })
    }

    const fourth = await post(
      "/v1/activate",
      { key: key.key, hwid: `vc-${"a".repeat(31)}4` },
      { keys: [key], devices },
      { KEY_DEVICE_LIMIT: "abc" },
    )

    expect(fourth.status).toBe(403)
    expect(await fourth.json()).toMatchObject({ error: "no_seats", code: "E-NO_SEATS" })
  })

  test("a key with no seats answers an empty list, not a 404", async () => {
    const response = await call(`/v1/key/${key.key}/devices`, { keys: [key], devices: [] })

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ devices: [] })
  })

  test("a write method is a 405 with the allowed one named", async () => {
    const response = await worker.fetch(
      new Request(`https://license.test/v1/key/${key.key}/devices`, { method: "POST" }),
      env({ keys: [key] }),
    )

    expect(response.status).toBe(405)
    expect(response.headers.get("allow")).toBe("GET")
  })
})

describe("delete a seat", () => {
  const first = { key: key.key, hwid: `vc-${"1".repeat(32)}`, first_seen: now - 5_000 }
  const second = { key: key.key, hwid: `vc-${"2".repeat(32)}`, first_seen: now - 1_000 }

  const drop = (hwid: string, tables: Parameters<typeof makeDB>[0], extra: Record<string, unknown> = {}) =>
    worker.fetch(
      new Request(`https://license.test/v1/key/${key.key}/devices/${hwid}`, { method: "DELETE" }),
      env(tables, extra),
    )

  test("frees the named seat and leaves the other one", async () => {
    const devices: Row[] = [first, second]
    const response = await drop(first.hwid, { keys: [key], devices })

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ key: key.key, removed: 1 })
    expect(devices.map((row) => row.hwid)).toEqual([second.hwid])
  })

  test("the freed seat can be taken by a new machine", async () => {
    const devices: Row[] = [first, second, { key: key.key, hwid: `vc-${"3".repeat(32)}`, first_seen: now }]
    const incoming = `vc-${"4".repeat(32)}`

    const full = await post("/v1/activate", { key: key.key, hwid: incoming }, { keys: [key], devices })
    expect(full.status).toBe(403)

    await drop(second.hwid, { keys: [key], devices })

    const response = await post("/v1/activate", { key: key.key, hwid: incoming }, { keys: [key], devices })

    expect(response.status).toBe(200)
    // The table holds the keyed hash now, not the id: the seat is taken and the machine's name is not stored.
    expect(devices).toHaveLength(3)
    expect(devices.map((row) => row.hwid)).toContainEqual(expect.stringMatching(/^vh-[a-f0-9]{32}$/))
  })

  test("a seat that is not there is a named 404, not a silent success", async () => {
    const response = await drop(`vc-${"9".repeat(32)}`, { keys: [key], devices: [first] })

    expect(response.status).toBe(404)
    expect(await response.json()).toMatchObject({ error: "no_seat", code: "E-NO_SEAT" })
  })

  test("an unknown key is a 404", async () => {
    const response = await worker.fetch(
      new Request(`https://license.test/v1/key/VC-ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ/devices/${first.hwid}`, { method: "DELETE" }),
      env({ keys: [key], devices: [first] }),
    )

    expect(response.status).toBe(404)
    expect(await response.json()).toMatchObject({ error: "invalid_key" })
  })

  test("an id that is not the app's shape is a 400, so a typo cannot delete a seat", async () => {
    const response = await drop("vc-1", { keys: [key], devices: [first] })

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ error: "device", code: "E-DEVICE" })
  })

  test("the id may be sent in any case, because both ends fold it", async () => {
    const stored = `vc-${"ab".repeat(16)}`
    const devices: Row[] = [{ ...first, hwid: stored }, second]
    const response = await drop(`vc-${"AB".repeat(16)}`, { keys: [key], devices })

    expect(response.status).toBe(200)
    expect(devices.map((row) => row.hwid)).toEqual([second.hwid])
  })

  test("an upper-case id is stored folded, so it cannot take a second seat", async () => {
    const devices: Row[] = []
    const upper = `vc-${"AB".repeat(16)}`

    const response = await post("/v1/activate", { key: key.key, hwid: upper }, { keys: [key], devices })

    expect(response.status).toBe(200)
    // One row, and its id is already folded into a hash: a second activation from any case finds the same row.
    expect(devices).toHaveLength(1)
    expect(devices[0]!.hwid).toMatch(/^vh-[a-f0-9]{32}$/)
  })

  test("a read method is a 405 with delete named", async () => {
    const response = await call(`/v1/key/${key.key}/devices/${first.hwid}`, { keys: [key] })

    expect(response.status).toBe(405)
    expect(response.headers.get("allow")).toBe("DELETE")
  })
})

describe("revoked keys", () => {
  const hwid = `vc-${"e".repeat(32)}`
  const listed = async (key: string, reason = "refund") => [{ key_id: await keyId(key), revoked_at: now, reason }]

  test("a revoked key mints no lease and spends no seat", async () => {
    const devices: Row[] = []
    const response = await post(
      "/v1/activate",
      { key: key.key, hwid },
      { keys: [key], devices, revoked: await listed(key.key) },
    )

    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ error: "revoked", code: "E-REVOKED" })
    expect(devices).toHaveLength(0)
  })

  test("another key's row does not stop this one", async () => {
    const response = await post(
      "/v1/activate",
      { key: key.key, hwid },
      { keys: [key], devices: [], revoked: await listed("VC-BBBBB-CCCCC-DDDDD-EEEEE") },
    )

    expect(response.status).toBe(200)
    expect((await response.json()).lease).toBeString()
  })

  test("a missing table fails open, because a late migration is not a lockout", async () => {
    const missing = Object.assign([], {
      find: () => {
        throw new Error("no such table: revoked")
      },
    })

    const response = await post(
      "/v1/activate",
      { key: key.key, hwid },
      { keys: [key], devices: [], revoked: missing as Row[] },
    )

    expect(response.status).toBe(200)
  })
})

describe("revoke a key", () => {
  const hwid = `vc-${"f".repeat(32)}`
  const secret = { ADMIN_TOKEN: "test-admin" }
  const revoke = (body: unknown, headers: Record<string, string> = { "x-admin-token": "test-admin" }, tables: Parameters<typeof makeDB>[0] = { keys: [key] }) =>
    post("/v1/revoke", body, tables, secret, headers)

  test("stops the key, and activate then refuses it", async () => {
    const tables: Parameters<typeof makeDB>[0] = { keys: [key], devices: [] }
    const response = await revoke({ key: key.key, reason: "refund" }, undefined, tables)

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ revoked: true, keyId: await keyId(key.key) })
    expect(tables.revoked).toHaveLength(1)

    // The same tables then refuse a lease for that key, end to end.
    const activate = await post("/v1/activate", { key: key.key, hwid }, tables)

    expect(activate.status).toBe(403)
    expect(await activate.json()).toMatchObject({ error: "revoked", code: "E-REVOKED" })
  })

  test("revoking twice keeps one row", async () => {
    const tables: Parameters<typeof makeDB>[0] = { keys: [key] }

    await revoke({ key: key.key, reason: "first" }, undefined, tables)
    const second = await revoke({ key: key.key, reason: "second" }, undefined, tables)

    expect(second.status).toBe(200)
    expect(tables.revoked).toHaveLength(1)
    expect(tables.revoked?.[0]?.reason).toBe("second")
  })

  test("a lower-case key is the same key", async () => {
    const tables: Parameters<typeof makeDB>[0] = { keys: [key] }
    const response = await revoke({ key: key.key.toLowerCase() }, undefined, tables)

    expect(response.status).toBe(200)
    expect(tables.revoked?.[0]?.key_id).toBe(await keyId(key.key))
  })

  test("no token, a wrong token and a token in the query string are all a 404", async () => {
    const noToken = await post("/v1/revoke", { key: key.key }, { keys: [key] }, secret)
    const wrong = await revoke({ key: key.key }, { "x-admin-token": "nope" })
    const query = await post("/v1/revoke?token=test-admin", { key: key.key }, { keys: [key] }, secret)

    for (const response of [noToken, wrong, query]) {
      expect(response.status).toBe(404)
      expect(await response.json()).toMatchObject({ error: "not_found" })
    }
  })

  test("an unset admin secret makes the route a 404 even with the header", async () => {
    const response = await post("/v1/revoke", { key: key.key }, { keys: [key] })

    expect(response.status).toBe(404)
  })

  test("a missing key is a 400", async () => {
    const response = await revoke({ reason: "no key" })

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ error: "bad_request", code: "E-BAD_REQUEST" })
  })

  test("a read method is a 405 with post named", async () => {
    const response = await call("/v1/revoke", { keys: [key] })

    expect(response.status).toBe(405)
    expect(response.headers.get("allow")).toBe("POST")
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
      "/v1/stats",
      "/v1/key/VC-AAAAA-BBBBB-CCCCC-DDDDD",
    ]

    for (const path of paths) {
      const response = await worker.fetch(
        new Request(`https://license.test${path}`, { method: "OPTIONS", headers: { origin: "https://vintagecode.pages.dev" } }),
        env({}),
      )

      expect({ path, status: response.status }).toEqual({ path, status: 204 })
      expect(response.headers.get("access-control-allow-origin")).toBe("https://vintagecode.pages.dev")
    }
  })
})

describe("cors allow list", () => {
  const get = (origin?: string) =>
    worker.fetch(
      new Request("https://license.test/health", origin === undefined ? {} : { headers: { origin } }),
      env({}),
    )

  test("the download site is echoed back", async () => {
    const response = await get("https://vintagecode.pages.dev")

    expect(response.headers.get("access-control-allow-origin")).toBe("https://vintagecode.pages.dev")
    expect(response.headers.get("vary")).toContain("origin")
  })

  test("the desktop renderer's own scheme is echoed back", async () => {
    // The window loads from `oc://renderer`, so that is the origin its fetch sends. A file:// origin
    // would be `null`, and the app is not loaded that way.
    expect((await get("oc://renderer")).headers.get("access-control-allow-origin")).toBe("oc://renderer")
    expect((await get("null")).headers.get("access-control-allow-origin")).toBeNull()
  })

  test("APP_ORIGIN adds a dev origin and nothing else", async () => {
    const dev = await worker.fetch(
      new Request("https://license.test/health", { headers: { origin: "http://localhost:5173" } }),
      env({}, { APP_ORIGIN: "http://localhost:5173" }),
    )

    expect(dev.headers.get("access-control-allow-origin")).toBe("http://localhost:5173")

    // A trailing comma or a space must not turn into an empty match that allows any page.
    const blank = await worker.fetch(
      new Request("https://license.test/health", { headers: { origin: "https://evil.example" } }),
      env({}, { APP_ORIGIN: ", ," }),
    )

    expect(blank.headers.get("access-control-allow-origin")).toBeNull()
  })

  test("another site gets no allow-origin, though the answer is still served", async () => {
    const response = await get("https://evil.example")

    // CORS is the browser's rule, so the request still answers; the browser then refuses to hand the
    // body to the page. No header means exactly that.
    expect(response.status).toBe(200)
    expect(response.headers.get("access-control-allow-origin")).toBeNull()
  })

  test("a client with no origin needs no header, so curl and support tools still work", async () => {
    const response = await get()

    expect(response.status).toBe(200)
    expect(response.headers.get("access-control-allow-origin")).toBeNull()
  })

  test("a preflight from another site carries no allow-origin", async () => {
    const response = await worker.fetch(
      new Request("https://license.test/v1/activate", { method: "OPTIONS", headers: { origin: "https://evil.example" } }),
      env({}),
    )

    expect(response.status).toBe(204)
    expect(response.headers.get("access-control-allow-origin")).toBeNull()
  })
})

describe("the weekly key count", () => {
  const secret = { ADMIN_TOKEN: "test-admin" }
  const monday = Date.UTC(2026, 11, 7)
  const week = (days: number, uid: string) => ({
    key: `VC-${uid.toUpperCase()}-00000-00000-00000`,
    uid,
    hours: 24,
    created_at: monday + days * 86_400_000,
    expires_at: monday + 365 * 86_400_000,
  })
  const ask = (path: string, tables: Parameters<typeof makeDB>[0], extra: Record<string, unknown> = secret, headers: Record<string, string> = { "x-admin-token": "test-admin" }) =>
    worker.fetch(new Request(`https://license.test${path}`, { headers }), env(tables, extra))

  test("without the admin token the route does not exist", async () => {
    const missing = await ask("/v1/stats", { keys: [week(0, "vc-one")] }, secret, {})
    const wrong = await ask("/v1/stats", { keys: [week(0, "vc-one")] }, secret, { "x-admin-token": "nope" })

    expect([missing.status, wrong.status]).toEqual([404, 404])
    expect(await missing.json()).toMatchObject({ error: "not_found", code: "E-NOT_FOUND" })
  })

  test("an unset secret keeps the route closed even with a header", async () => {
    const response = await ask("/v1/stats", { keys: [week(0, "vc-one")] }, {})

    expect(response.status).toBe(404)
  })

  test("the count is one row per week, newest first, and names no key and no owner", async () => {
    const tables = { keys: [week(0, "vc-one"), week(2, "vc-two"), week(7, "vc-three")] }
    const response = await ask("/v1/stats", tables)
    const text = await response.text()

    expect(response.status).toBe(200)
    expect(JSON.parse(text)).toEqual({ weeks: [{ week: "2026-12-14", keys: 1 }, { week: "2026-12-07", keys: 2 }], total: 3, asked: 12 })
    for (const owner of ["vc-one", "vc-two", "vc-three"]) expect(text).not.toContain(owner)
    expect(text).not.toContain("VC-")
  })

  test("an empty key table is an empty list, not an error", async () => {
    const body = await (await ask("/v1/stats", { keys: [] })).json()

    expect(body).toEqual({ weeks: [], total: 0, asked: 12 })
  })

  test("a weeks limit keeps the newest weeks, and a bad one falls back to twelve", async () => {
    const tables = { keys: [week(0, "vc-one"), week(7, "vc-two"), week(14, "vc-three")] }
    const one = await (await ask("/v1/stats?weeks=1", tables)).json()
    const bad = await (await ask("/v1/stats?weeks=abc", tables)).json()
    const huge = await (await ask("/v1/stats?weeks=9999", tables)).json()

    expect(one.weeks).toEqual([{ week: "2026-12-21", keys: 1 }])
    expect(one.total).toBe(1)
    expect(bad.asked).toBe(12)
    expect(huge.asked).toBe(520)
  })

  test("a dead database is a 500, not a count of zero", async () => {
    const response = await ask("/v1/stats", { down: true })

    expect(response.status).toBe(500)
    expect(await response.json()).toMatchObject({ error: "server" })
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

describe("activation throttle", () => {
  const live = () => ({
    keys: [{ ...key, created_at: Date.now() - 60_000, expires_at: Date.now() + 86_400_000 }],
    devices: [{ key: key.key, hwid: "vc-0123456789abcdef0123456789abcdef", first_seen: Date.now() }],
    throttle: [],
  })

  test("a known device activates normally", async () => {
    const response = await post("/v1/activate", { key: key.key, hwid: "vc-0123456789abcdef0123456789abcdef" }, live())

    expect(response.status).toBe(200)
    expect((await response.json()).lease).toBeString()
  })

  test("the twenty-first activation in a window is a 429 with a retry-after", async () => {
    const tables = live()
    const body = { key: "VC-WRONG-WRONG-WRONG-WRONG", hwid: "vc-0123456789abcdef0123456789abcdef" }

    for (let attempt = 1; attempt <= 20; attempt += 1) {
      const response = await post("/v1/activate", body, tables)
      expect({ attempt, status: response.status }).toEqual({ attempt, status: 404 })
    }

    const blocked = await post("/v1/activate", body, tables)

    expect(blocked.status).toBe(429)
    expect(await blocked.json()).toMatchObject({ error: "too_many", code: "E-TOO_MANY" })
    expect(blocked.headers.get("retry-after")).toBe("600")
  })

  test("the throttle table keeps no address: the bucket is a keyed hash", async () => {
    const tables = live()
    const body = { key: "VC-WRONG-WRONG-WRONG-WRONG", hwid: "vc-0123456789abcdef0123456789abcdef" }

    await post("/v1/activate", body, tables, {}, { "cf-connecting-ip": "203.0.113.9" })
    await post("/v1/activate", body, tables, {}, { "cf-connecting-ip": "203.0.113.9" })

    const buckets = (tables.throttle ?? []).map((row) => String(row.bucket))

    expect(buckets.length).toBeGreaterThan(0)
    for (const bucket of buckets) expect({ bucket, hash: /^[0-9a-f]{16}$/.test(bucket) }).toEqual({ bucket, hash: true })
    expect(buckets.some((bucket) => bucket.includes("203.0.113.9"))).toBe(false)
    expect(buckets.some((bucket) => bucket.includes("activate"))).toBe(false)
  })

  test("a missing throttle table fails open, because a limiter outage is not a customer outage", async () => {
    const tables = live()
    const deny = () => {
      throw new Error("no such table: throttle")
    }

    // A limiter whose own table was never migrated must not refuse anybody.
    const unrunnable = Object.assign([], { find: deny, push: deny })
    const response = await post("/v1/activate", { key: key.key, hwid: "vc-0123456789abcdef0123456789abcdef" }, { ...tables, throttle: unrunnable })

    expect(response.status).toBe(200)
  })

  test("the dry-run oracle is not counted, so a deploy check cannot lock the real route", async () => {
    const tables = live()

    for (let attempt = 1; attempt <= 25; attempt += 1) {
      const response = await post(
        "/v1/activate?dry=1",
        { key: key.key, hwid: `vc-${"d".repeat(32)}` },
        tables,
        { DRY_TOKEN: "test-dry" },
        { "x-dry-token": "test-dry" },
      )

      expect({ attempt, status: response.status }).toEqual({ attempt, status: 200 })
    }

    expect(tables.throttle).toHaveLength(0)
  })
})

describe("activation body", () => {
  test("a non-string field is a 400, not a 500", async () => {
    for (const body of [{ key: 123, hwid: "vc-0123456789abcdef0123456789abcdef" }, { key: "VC-AAAAA-BBBBB-CCCCC-DDDDD", hwid: 42 }, { key: null }]) {
      const response = await post("/v1/activate", body, { keys: [key] })

      expect({ body, status: response.status }).toEqual({ body, status: 400 })
      expect(await response.json()).toMatchObject({ error: "bad_request", code: "E-BAD_REQUEST" })
    }
  })

  test("a key pasted in lower case still activates", async () => {
    const tables = {
      keys: [{ ...key, created_at: Date.now() - 60_000, expires_at: Date.now() + 86_400_000 }],
      devices: [{ key: key.key, hwid: "vc-0123456789abcdef0123456789abcdef", first_seen: Date.now() }],
    }

    const response = await post("/v1/activate", { key: key.key.toLowerCase(), hwid: "vc-0123456789abcdef0123456789abcdef" }, tables)

    expect(response.status).toBe(200)
  })
})

describe("gate callback", () => {
  const realFetch = globalThis.fetch

  afterEach(() => {
    globalThis.fetch = realFetch
  })

  function stubGate(valid = true) {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ valid }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch
  }

  test("the callback trace keeps the first six characters of the token and no more", async () => {
    stubGate()

    const token = "wwtok-1234567890abcdef"
    const lines: string[] = []
    const original = console.log

    console.log = (line: unknown) => {
      lines.push(String(line))
    }

    try {
      const response = await call(`/v1/gate/workink/callback?uid=vc-device-1&token=${token}`, { keys: [] })
      expect(response.status).toBe(200)
    } finally {
      console.log = original
    }

    const trace = lines
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .find((line) => line.event === "gate_callback")

    expect(trace).toMatchObject({ event: "gate_callback", token: "wwtok-…", result: "ok" })
    expect(lines.join("\n")).not.toContain(token)
  })

  function stubGateInfo(info: Record<string, unknown>) {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ valid: true, info }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as typeof fetch
  }

  test("a token from another link is refused when WORKINK_LINK_ID is set", async () => {
    stubGateInfo({ linkId: 999 })

    const tables = { keys: [] as Row[], gates: [] as Row[], pending: [] as Row[] }
    const response = await call("/v1/gate/workink/callback?uid=vc-device-1&token=other", tables, {
      WORKINK_LINK_ID: "33YT",
    })

    expect(response.status).toBe(400)
    // Nothing was minted for a gate this link did not run.
    expect(tables.keys).toHaveLength(0)
    expect(tables.gates).toHaveLength(0)
  })

  test("the right link is accepted, and an answer with no link id is too", async () => {
    stubGateInfo({ linkId: 33 })

    const mine = { keys: [] as Row[], gates: [] as Row[], pending: [] as Row[] }
    const accepted = await call("/v1/gate/workink/callback?uid=vc-device-1&token=mine", mine, { WORKINK_LINK_ID: "33" })

    expect(accepted.status).toBe(200)
    expect(mine.keys).toHaveLength(1)

    // The public `isValid` check cannot name a link. Refusing every answer without one would turn a
    // stale API key into a dead gate, so an unnamed answer is let through.
    stubGateInfo({})

    const unnamed = { keys: [] as Row[], gates: [] as Row[], pending: [] as Row[] }
    const through = await call("/v1/gate/workink/callback?uid=vc-device-1&token=plain", unnamed, { WORKINK_LINK_ID: "33" })

    expect(through.status).toBe(200)
    expect(unnamed.keys).toHaveLength(1)
  })

  test("the thank-you page shows the key and a copy button", async () => {
    stubGate()

    const response = await call("/v1/gate/workink/callback?uid=vc-device-1&token=fresh", { keys: [] })
    const html = await response.text()

    expect(response.status).toBe(200)
    // The key the row was minted with is on the page, not only in the app.
    expect(html).toMatch(/VC-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}/)
    expect(html).toContain("id=\"copy\"")
    expect(html).toContain("Copy key")
    // A refusal page carries no key, so a mistyped link cannot show one.
    const refused = await call("/v1/gate/workink/callback?uid=vc-device-1", { keys: [] })

    expect(await refused.text()).not.toContain("id=\"copy\"")
  })

  test("a gate token is spent once: the second callback mints nothing", async () => {
    // Work.ink answers one use only; this stub behaves the same way, so the test measures what the
    // worker does with the second answer instead of what the first one says.
    let uses = 0
    globalThis.fetch = (async () => {
      uses += 1

      return new Response(JSON.stringify({ valid: uses === 1 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    }) as typeof fetch

    const tables = { keys: [] as Row[], gates: [] as Row[], pending: [] as Row[] }
    const first = await call("/v1/gate/workink/callback?uid=vc-device-1&token=spent", tables)
    const second = await call("/v1/gate/workink/callback?uid=vc-device-1&token=spent", tables)

    expect(first.status).toBe(200)
    expect(second.status).toBe(400)
    // One gate, one key, and the ladder climbed once.
    expect(tables.keys).toHaveLength(1)
    expect(tables.gates[0]?.checkpoints).toBe(1)
  })

  test("a mistyped KEY_DAYS cannot mint a key that never ends", async () => {
    stubGate()

    const tables = { keys: [] as Row[], gates: [] as Row[], pending: [] as Row[] }
    const before = Date.now()
    const response = await call("/v1/gate/workink/callback?uid=vc-device-1&token=abc", tables, { KEY_DAYS: "abc" })

    expect(response.status).toBe(200)

    const minted = tables.keys[0]!
    const days = (minted.expires_at - before) / 86_400_000

    // NaN would store as NULL, and `NULL <= now` is falsy, which reads as live forever.
    expect(Number.isFinite(minted.expires_at)).toBe(true)
    expect(days).toBeGreaterThan(364)
    expect(days).toBeLessThan(366)
  })

  test("a valid gate mints the first tier and stages it for the app", async () => {
    stubGate()

    const tables = { keys: [] as Row[], gates: [] as Row[], pending: [] as Row[] }
    const response = await call("/v1/gate/workink/callback?uid=vc-device-1&token=abc", tables)

    expect(response.status).toBe(200)
    expect(tables.gates[0]).toMatchObject({ uid: "vc-device-1", checkpoints: 1 })
    expect(tables.keys[0]).toMatchObject({ uid: "vc-device-1", hours: 24 })
    expect(tables.pending[0]).toMatchObject({ uid: "vc-device-1", hours: 24 })
  })

  test("a token Work.ink refuses mints nothing", async () => {
    stubGate(false)

    const tables = { keys: [] as Row[], gates: [] as Row[], pending: [] as Row[] }
    const response = await call("/v1/gate/workink/callback?uid=vc-device-1&token=abc", tables)

    expect(response.status).toBe(400)
    expect(tables.keys).toHaveLength(0)
    expect(tables.pending).toHaveLength(0)
  })
})

describe("key lookup is limited too", () => {
  test("the twenty-first lookup in a window is a 429", async () => {
    const tables = { keys: [key], throttle: [] as Row[] }

    for (let attempt = 1; attempt <= 20; attempt += 1) {
      const response = await call("/v1/key/VC-ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ", tables)
      expect({ attempt, status: response.status }).toEqual({ attempt, status: 404 })
    }

    const blocked = await call("/v1/key/VC-ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ", tables)

    expect(blocked.status).toBe(429)
    expect(blocked.headers.get("retry-after")).toBe("600")
  })
})

describe("gate start", () => {
  const realFetch = globalThis.fetch

  afterEach(() => {
    globalThis.fetch = realFetch
  })

  // The override call is the only outbound hop `start` makes. Stubbing it keeps the test offline and
  // lets it assert the destination the worker actually hands Work.ink.
  function stubOverride() {
    const seen: string[] = []

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      seen.push(String(input))
      return new Response(JSON.stringify({ sr: "stub-sr" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    }) as typeof fetch

    return seen
  }

  const configured = { WORKINK_LINK: "https://work.ink/33YT/vintagecode", WORKINK_API_BASE: "https://work.ink" }

  test("builds a per-device return URL and redirects to the link", async () => {
    const seen = stubOverride()

    const response = await call("/v1/gate/workink/start?uid=vc-device-1", {}, {
      ...configured,
      PUBLIC_BASE_URL: "https://license.test",
    })

    expect(response.status).toBe(302)
    expect(response.headers.get("location")).toBe("https://work.ink/33YT/vintagecode?sr=stub-sr")
    expect(seen[0]).toContain(encodeURIComponent("https://license.test/v1/gate/workink/callback?uid=vc-device-1"))
    expect(seen[0]).toContain(encodeURIComponent("{TOKEN}"))
  })

  test("an unset return path is a named 500, not a throw and not a work.ink redirect", async () => {
    const seen = stubOverride()

    const response = await call("/v1/gate/workink/start?uid=vc-device-1", {}, configured)

    expect(response.status).toBe(500)
    expect(await response.json()).toMatchObject({ error: "gate_unconfigured", detail: "PUBLIC_BASE_URL" })
    // Nothing was asked of Work.ink, so no gate was started with a bad destination.
    expect(seen).toHaveLength(0)
  })

  test("a missing uid is a 400 before anything leaves the worker", async () => {
    const seen = stubOverride()

    const response = await call("/v1/gate/workink/start", {}, { ...configured, PUBLIC_BASE_URL: "https://license.test" })

    expect(response.status).toBe(400)
    expect(seen).toHaveLength(0)
  })

  test("a trailing slash on the return path does not become a double slash", async () => {
    const seen = stubOverride()

    await call("/v1/gate/workink/start?uid=vc-device-1", {}, {
      ...configured,
      PUBLIC_BASE_URL: "https://license.test///",
    })

    expect(seen[0]).toContain(encodeURIComponent("https://license.test/v1/gate/workink/callback"))
    expect(seen[0]).not.toContain(encodeURIComponent("license.test//"))
  })
})

describe("a blocked gate link", () => {
  test("the help page is served, and a wrong method is a 405", async () => {
    const response = await call("/v1/gate/workink/blocked", {})
    const html = await response.text()

    expect(response.status).toBe(200)
    expect(html).toContain("The gate link did not open")
    expect(html).toContain("Nothing was charged")
    // No key is minted or shown by a help page.
    expect(html).not.toContain("id=\"copy\"")
    expect(html).not.toMatch(/VC-[A-Z0-9]{5}-[A-Z0-9]{5}/)

    const wrong = await post("/v1/gate/workink/blocked", {}, {})

    expect(wrong.status).toBe(405)
    expect(wrong.headers.get("allow")).toBe("GET")
  })
})

describe("gate start throttle", () => {
  test("the twenty-first start in a window is a 429 with a retry-after", async () => {
    // The one outbound hop is stubbed with a constant answer, so the twenty allowed starts stay
    // offline; this test is about the counter, not the destination.
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ sr: "stub-sr" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as typeof fetch

    const tables = { throttle: [] }
    const settings = {
      WORKINK_LINK: "https://work.ink/33YT/vintagecode",
      WORKINK_API_BASE: "https://work.ink",
      PUBLIC_BASE_URL: "https://license.test",
    }

    for (let attempt = 1; attempt <= 20; attempt += 1) {
      const response = await call("/v1/gate/workink/start?uid=vc-device-1", tables, settings)
      expect({ attempt, status: response.status }).toEqual({ attempt, status: 302 })
    }

    const blocked = await call("/v1/gate/workink/start?uid=vc-device-1", tables, settings)

    expect(blocked.status).toBe(429)
    expect(await blocked.json()).toMatchObject({ error: "too_many" })
    expect(blocked.headers.get("retry-after")).toBe("600")
  })
})

describe("request log", () => {
  // `console.log` is replaced for one call and put back in a `finally`, so a failed assertion cannot
  // leave the rest of the file silent.
  const captured = async (run: () => Promise<Response>) => {
    const lines: string[] = []
    const errors: string[] = []
    const original = console.log
    const originalError = console.error
    let response: Response

    console.log = (line: unknown) => {
      lines.push(String(line))
    }

    console.error = (...parts: unknown[]) => {
      errors.push(parts.map((part) => (typeof part === "string" ? part : JSON.stringify(part))).join(" "))
    }

    try {
      response = await run()
    } finally {
      console.log = original
      console.error = originalError
    }

    return { response: response!, lines, errors, line: JSON.parse(lines.at(-1) ?? "{}") as Record<string, unknown> }
  }

  test("a served request logs one JSON line with route, status and duration", async () => {
    const { response, lines, line } = await captured(() => call("/health?probe=1", { keys: [] }))

    expect(response.status).toBe(200)
    expect(lines).toHaveLength(1)
    expect(line).toMatchObject({ event: "request", route: "/health", status: 200 })
    expect(typeof line.ms).toBe("number")
    expect(line.ms as number).toBeGreaterThanOrEqual(0)
    // The query string is not part of the line: the route was chosen from the path alone.
    expect(lines[0]).not.toContain("probe")
  })

  test("a key path is logged as its family, so the key stays out", async () => {
    const { line, lines } = await captured(() => call("/v1/key/VC-AAAAA-BBBBB-CCCCC-DDDDD", { keys: [key] }))

    expect(line).toMatchObject({ route: "/v1/key", status: 200 })
    expect(lines[0]).not.toContain(key.key)
  })

  test("a preflight and an unknown path still log a line", async () => {
    const preflight = await captured(() =>
      worker.fetch(new Request("https://license.test/v1/status", { method: "OPTIONS" }), env({ keys: [] })),
    )

    expect(preflight.line).toMatchObject({ route: "preflight", status: 204 })

    const missing = await captured(() => call("/v1/nothing", { keys: [] }))

    expect(missing.line).toMatchObject({ route: "not_found", status: 404 })
  })

  test("a route that throws logs status 500", async () => {
    // `down: true` makes every D1 call throw, so `/v1/status` fails inside the router.
    const { line } = await captured(() => call("/v1/status?uid=vc-device-1", { down: true }))

    expect(line).toMatchObject({ route: "/v1/status", status: 500 })
  })

  test("a failing key lookup names the route and leaves the key out of both lines", async () => {
    const { line, lines, errors } = await captured(() =>
      call("/v1/key/VC-AAAAA-BBBBB-CCCCC-DDDDD", { down: true }),
    )

    expect(line).toMatchObject({ route: "/v1/key", status: 500 })
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain("/v1/key")
    expect([...lines, ...errors].join("\n")).not.toContain("VC-AAAAA-BBBBB-CCCCC-DDDDD")
  })
})

describe("throttle sweep", () => {
  test("a dead window is swept on the first hit of a live one", async () => {
    const current = Math.floor(Date.now() / (600 * 1000))
    const tables = {
      keys: [key],
      throttle: [
        { bucket: "activate:local", window: current - 40, count: 99 },
        { bucket: "lookup:local", window: current - 3, count: 7 },
      ],
    }

    await call("/v1/key/VC-ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ", tables)

    // The sweep is fire-and-forget, so give its promise a turn to settle.
    await new Promise((resolve) => setTimeout(resolve, 0))

    const windows = tables.throttle.map((row) => row.window)

    // Everything from an older window is gone; only the one just written survives.
    expect(windows).toEqual([current])
  })
})
