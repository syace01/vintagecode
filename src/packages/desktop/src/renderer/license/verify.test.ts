// Proves the renderer verifier accepts a lease from a standard Ed25519 signer
// (the same shape the key server mints) and rejects the cases that matter:
// another device, a changed payload, a foreign key, and an expired lease.

import { describe, expect, test } from "bun:test"
import { generateKeyPairSync, sign, type KeyObject } from "node:crypto"
import { verifyLease, type Claims } from "./verify"

const NOW = 1_700_000_100

const ours = generateKeyPairSync("ed25519")
const stranger = generateKeyPairSync("ed25519")

function publicB64(key: KeyObject) {
  return key.export({ type: "spki", format: "der" }).toString("base64")
}

const PUBLIC_KEY = publicB64(ours.publicKey)

function lease(overrides: Partial<Claims> = {}, signer: KeyObject = ours.privateKey) {
  const claims: Claims = {
    v: 1,
    kid: "vc-test",
    hwid: "vc-0123456789ab",
    keyId: "0123456789abcdef",
    plan: "free-24h",
    iat: 1_699_913_700,
    exp: NOW + 24 * 3600,
    jti: "test-lease",
    ...overrides,
  }

  const payload = new TextEncoder().encode(JSON.stringify(claims))
  const signature = sign(null, payload, signer)
  return {
    claims,
    token: `${Buffer.from(payload).toString("base64url")}.${Buffer.from(signature).toString("base64url")}`,
  }
}

describe("lease verifier", () => {
  test("accepts a lease from a standard Ed25519 signer", async () => {
    const { claims, token } = lease()
    const result = await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW })

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.claims.plan).toBe("free-24h")
  })

  test("rejects a lease minted for another device", async () => {
    const { token } = lease()
    const result = await verifyLease(token, PUBLIC_KEY, { hwid: "vc-ffffffffffff", now: NOW })

    expect(result).toEqual({ ok: false, reason: "device" })
  })

  test("rejects a changed payload", async () => {
    const { claims, token } = lease()
    const [payload, signature] = token.split(".")
    const forged = { ...claims, exp: claims.exp + 365 * 24 * 3600 }
    const swapped = `${Buffer.from(JSON.stringify(forged)).toString("base64url")}.${signature}`

    expect(payload).toBeDefined()
    const result = await verifyLease(swapped, PUBLIC_KEY, { now: NOW })
    expect(result).toEqual({ ok: false, reason: "signature" })
  })

  test("rejects a lease from another key", async () => {
    const { token } = lease({}, stranger.privateKey)
    const result = await verifyLease(token, PUBLIC_KEY, { now: NOW })

    expect(result).toEqual({ ok: false, reason: "signature" })
  })

  // The gate sends its full 35-character device id to /v1/activate, and the
  // server signs the string it was sent. A check against a shortened id therefore
  // rejects a lease the server minted, and the app never opens.
  test("checks the full device id, not a shortened form", async () => {
    const hwid = "vc-0123456789abcdef0123456789abcdef"
    const { token } = lease({ hwid })

    const full = await verifyLease(token, PUBLIC_KEY, { hwid, now: NOW })
    const short = await verifyLease(token, PUBLIC_KEY, { hwid: hwid.slice(0, 16), now: NOW })

    expect(full.ok).toBe(true)
    expect(short).toEqual({ ok: false, reason: "device" })
  })

  test("rejects an expired lease", async () => {
    const { token } = lease({ exp: NOW - 1 })
    const result = await verifyLease(token, PUBLIC_KEY, { now: NOW })

    expect(result).toEqual({ ok: false, reason: "expired" })
  })

  // One second of life is still life: a clock that rounds the wrong way must not close the app early.
  test("accepts a lease with one second left", async () => {
    const { claims, token } = lease({ exp: NOW + 1 })
    const result = await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW })

    expect(result.ok).toBe(true)
  })

  test("rejects a version 2 lease", async () => {
    const { token } = lease({ v: 2 as unknown as 1 })

    expect(await verifyLease(token, PUBLIC_KEY, { now: NOW })).toEqual({ ok: false, reason: "malformed" })
  })

  test("rejects a payload that is base64 but not JSON", async () => {
    const { token } = lease()
    const signature = token.split(".")[1]
    const payload = Buffer.from("not json").toString("base64url")

    expect(await verifyLease(`${payload}.${signature}`, PUBLIC_KEY, { now: NOW })).toEqual({ ok: false, reason: "malformed" })
  })

  test("rejects a signature of the wrong length", async () => {
    const { token } = lease()
    const [payload, signature] = token.split(".")
    const short = Buffer.from(signature!, "base64url").subarray(0, 16).toString("base64url")

    expect(await verifyLease(`${payload}.${short}`, PUBLIC_KEY, { now: NOW })).toEqual({ ok: false, reason: "signature" })
  })

  test("rejects a string exp", async () => {
    const { token } = lease({ exp: String(NOW + 3600) as unknown as number })

    expect(await verifyLease(token, PUBLIC_KEY, { now: NOW })).toEqual({ ok: false, reason: "malformed" })
  })

  test("rejects an empty kid", async () => {
    const { token } = lease({ kid: "" })

    expect(await verifyLease(token, PUBLIC_KEY, { now: NOW })).toEqual({ ok: false, reason: "malformed" })
  })

  test("reports unsupported for a public key that is not base64", async () => {
    const { token } = lease()

    expect(await verifyLease(token, "not base64!!", { now: NOW })).toEqual({ ok: false, reason: "unsupported" })
  })

  test("a lease with no key id still verifies, because older leases have none", async () => {
    const { claims, token } = lease({ keyId: undefined })

    expect((await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW })).ok).toBe(true)
  })

  test("a key id that is not text is a hand edit, so it is malformed", async () => {
    const { claims, token } = lease({ keyId: 42 as unknown as string })

    expect(await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW })).toEqual({
      ok: false,
      reason: "malformed",
    })
  })

  test("rejects a malformed lease without throwing", async () => {
    expect(await verifyLease("not-base64!!.alsonot", PUBLIC_KEY, { now: NOW })).toEqual({
      ok: false,
      reason: "malformed",
    })
    expect(await verifyLease("", PUBLIC_KEY, { now: NOW })).toEqual({ ok: false, reason: "malformed" })
    expect(await verifyLease("only-one-part", PUBLIC_KEY, { now: NOW })).toEqual({ ok: false, reason: "malformed" })
  })

  // A lease longer than two days is not something the shop mints; a key that signs one is not to be trusted.
  describe("the lease ceiling", () => {
    test("a 400-hour lease is refused", async () => {
      const { claims, token } = lease({ exp: NOW + 400 * 3600 })

      expect(await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW })).toEqual({
        ok: false,
        reason: "lifetime",
      })
    })

    test("a 47-hour lease still opens", async () => {
      const { claims, token } = lease({ exp: NOW + 47 * 3600 })

      expect((await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW })).ok).toBe(true)
    })

    test("the longest tier, 42 hours, is well inside the ceiling", async () => {
      // The worker signs a lease as long as the key's hours, and the top tier is 42. A 24-hour
      // ceiling would refuse that lease, so this case pins the room the tiers need.
      const { claims, token } = lease({ exp: NOW + 42 * 3600 })

      expect((await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW })).ok).toBe(true)
    })
  })

  test("a signature that differs in its last byte is refused", async () => {
    const { token } = lease()
    const [payload, signature] = token.split(".")
    const bytes = Buffer.from(signature!, "base64url")
    bytes[bytes.length - 1] = bytes[bytes.length - 1]! ^ 1

    expect(await verifyLease(`${payload}.${bytes.toString("base64url")}`, PUBLIC_KEY, { now: NOW })).toEqual({
      ok: false,
      reason: "signature",
    })
  })

  // A computer whose clock is wrong is not a lease that is wrong. It is handled here, because the person can
  // set the clock, and the app must say which one is at fault.
  describe("a wrong clock", () => {
    const TWO_DAYS = 2 * 24 * 3600

    test("two days ahead makes the lease look expired, so the gate asks for a key again", async () => {
      const { claims, token } = lease()
      const result = await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW + TWO_DAYS })

      expect(result).toEqual({ ok: false, reason: "expired" })
    })

    test("two days behind is named as a clock, not as a bad lease", async () => {
      const { claims, token } = lease()
      const result = await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW - TWO_DAYS })

      expect(result).toEqual({ ok: false, reason: "clock" })
    })

    test("a few minutes behind is inside the allowance", async () => {
      const { claims, token } = lease()
      const result = await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW - 240 })

      expect(result.ok).toBe(true)
    })

    test("five minutes behind the stamp is the edge, and one second more is refused", async () => {
      // A one-hour lease stamped at NOW, moved so the gap under test is exactly `iat - now`. The short
      // life keeps the 48-hour ceiling out of the way, so only the clock rule can answer.
      const { claims, token } = lease({ iat: NOW, exp: NOW + 3600 })

      expect((await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW - 300 })).ok).toBe(true)
      expect(await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW - 301 })).toEqual({
        ok: false,
        reason: "clock",
      })
    })
  })

  // A stored lease can be cut short by a full disk, a killed process or a hand edit of the store. Each cut
  // is checked here so the gate opens again instead of the app failing to start.
  describe("a truncated stored lease", () => {
    test("cut in the middle answers malformed, without throwing", async () => {
      const { token } = lease()

      expect(await verifyLease(token.slice(0, Math.floor(token.length / 2)), PUBLIC_KEY, { now: NOW })).toEqual({
        ok: false,
        reason: "malformed",
      })
    })

    test("cut at the end of the payload answers signature", async () => {
      const { token } = lease()
      const payload = token.split(".")[0]!

      expect(await verifyLease(`${payload}.`, PUBLIC_KEY, { now: NOW })).toEqual({ ok: false, reason: "signature" })
    })

    test("missing its last character is refused, by the signature or the shape", async () => {
      const result = await verifyLease(lease().token.slice(0, -1), PUBLIC_KEY, { now: NOW })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(["malformed", "signature"]).toContain(result.reason)
    })

    test("with a payload cut to half its bytes answers malformed", async () => {
      const { token } = lease()
      const [payload, signature] = token.split(".")
      const half = Buffer.from(payload!, "base64url").subarray(0, 20).toString("base64url")

      expect(await verifyLease(`${half}.${signature}`, PUBLIC_KEY, { now: NOW })).toEqual({
        ok: false,
        reason: "malformed",
      })
    })
  })
})

// The lease names the key that signed it. Two keys can be live at once, because a rotation ships a build that
// still takes the old one: without that, every lease already in the wild stops opening on the day of the change.
describe("accepted keys", () => {
  const current = { kid: "vc-current", key: PUBLIC_KEY }
  const previous = { kid: "vc-previous", key: publicB64(stranger.publicKey) }

  test("a lease names the kid this build knows", async () => {
    const { claims, token } = lease({ kid: "vc-current" })
    const result = await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW, keys: [current] })

    expect(result.ok).toBe(true)
  })

  test("a lease that names no known kid is refused, even when one of the keys would verify it", async () => {
    const { claims, token } = lease({ kid: "vc-retired" })

    expect(await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW, keys: [current] })).toEqual({
      ok: false,
      reason: "key",
    })
  })

  test("during a rotation a lease from the old kid still opens", async () => {
    const { claims, token } = lease({ kid: "vc-previous" }, stranger.privateKey)
    const result = await verifyLease(token, PUBLIC_KEY, {
      hwid: claims.hwid,
      now: NOW,
      keys: [current, previous],
    })

    expect(result.ok).toBe(true)
  })

  test("after the rotation the old kid stops opening", async () => {
    const { claims, token } = lease({ kid: "vc-previous" }, stranger.privateKey)

    expect(await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW, keys: [current] })).toEqual({
      ok: false,
      reason: "key",
    })
  })

  test("a lease signed by a key this build does not know is refused", async () => {
    const { claims, token } = lease({ kid: "vc-current" }, stranger.privateKey)

    expect(await verifyLease(token, PUBLIC_KEY, { hwid: claims.hwid, now: NOW, keys: [current] })).toEqual({
      ok: false,
      reason: "signature",
    })
  })
})
