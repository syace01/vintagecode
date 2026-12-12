// The lease parser, fed shapes a real worker never sends on purpose but an attacker or a bad deploy can.
//
// The verifier reads the exact bytes it was given: nothing is rewritten into a canonical form first, so these cases
// say what a machine holding a strange lease does — accept it, or name the reason it will not.

import { describe, expect, test } from "bun:test"
import { generateKeyPairSync, sign, type KeyObject } from "node:crypto"
import { verifyLease, type Claims } from "./verify"

const NOW = 1_700_000_100

const ours = generateKeyPairSync("ed25519")
const PUBLIC_KEY = ours.publicKey.export({ type: "spki", format: "der" }).toString("base64")

const claims: Claims = {
  v: 1,
  kid: "vc-test",
  hwid: "vc-0123456789ab",
  plan: "free-24h",
  iat: 1_699_913_700,
  exp: NOW + 24 * 3600,
  jti: "test-lease",
}

/** A token over any bytes, signed by the real key: the parser sees whatever these bytes are. */
function tokenOf(payload: Uint8Array, signer: KeyObject = ours.privateKey) {
  return `${Buffer.from(payload).toString("base64url")}.${Buffer.from(sign(null, payload, signer)).toString(
    "base64url",
  )}`
}

const of = (value: unknown) => tokenOf(new TextEncoder().encode(JSON.stringify(value)))

describe("the lease parser", () => {
  test("a payload whose fields were written in another order still verifies", async () => {
    // The signature covers the bytes, not a field order, so a signer that sorts its keys must not break a lease.
    const reordered = { jti: claims.jti, exp: claims.exp, iat: claims.iat, plan: claims.plan, hwid: claims.hwid, kid: claims.kid, v: claims.v }
    const result = await verifyLease(of(reordered), PUBLIC_KEY, { hwid: claims.hwid, now: NOW })

    expect(result.ok).toBe(true)
  })

  test("a payload with a field the app does not know is accepted and the field is kept", async () => {
    const result = await verifyLease(of({ ...claims, seat: 2 }), PUBLIC_KEY, { hwid: claims.hwid, now: NOW })

    expect(result.ok).toBe(true)
    if (result.ok) expect((result.claims as unknown as { seat: number }).seat).toBe(2)
  })

  test("a payload with no device id fails on the device, because the app has one to compare", async () => {
    const { hwid: _hwid, ...rest } = claims

    expect(await verifyLease(of(rest), PUBLIC_KEY, { hwid: claims.hwid, now: NOW })).toEqual({
      ok: false,
      reason: "device",
    })
  })

  test("a payload with no end time is malformed, not endless", async () => {
    const { exp: _exp, ...rest } = claims

    expect(await verifyLease(of(rest), PUBLIC_KEY, { hwid: claims.hwid, now: NOW })).toEqual({
      ok: false,
      reason: "malformed",
    })
  })

  test("base64url with or without padding is the same bytes", async () => {
    const [payload, signature] = of(claims).split(".")
    const pad = (value: string) => value + "=".repeat((4 - (value.length % 4)) % 4)

    expect((await verifyLease(`${payload}.${signature}`, PUBLIC_KEY, { hwid: claims.hwid, now: NOW })).ok).toBe(true)
    expect((await verifyLease(`${pad(payload!)}.${signature}`, PUBLIC_KEY, { hwid: claims.hwid, now: NOW })).ok).toBe(
      true,
    )
    expect(
      (await verifyLease(`${payload}.${pad(signature!)}`, PUBLIC_KEY, { hwid: claims.hwid, now: NOW })).ok,
    ).toBe(true)
  })

  test("a signature of 16 bytes or of 65 bytes is refused, not fed to the maths", async () => {
    const [payload, signature] = of(claims).split(".")
    const raw = Buffer.from(signature!, "base64url")

    for (const bytes of [raw.subarray(0, 16), Buffer.concat([raw, Buffer.from([0])])]) {
      expect(await verifyLease(`${payload}.${bytes.toString("base64url")}`, PUBLIC_KEY, { now: NOW })).toEqual({
        ok: false,
        reason: "signature",
      })
    }
  })

  test("a payload of one byte is malformed, not a crash", async () => {
    expect(await verifyLease(tokenOf(new Uint8Array([120])), PUBLIC_KEY, { now: NOW })).toEqual({
      ok: false,
      reason: "malformed",
    })
  })

  test("a payload of 100 KB still verifies, so size alone is not a refusal", async () => {
    const large = { ...claims, pad: "x".repeat(100 * 1024) }
    const result = await verifyLease(of(large), PUBLIC_KEY, { hwid: claims.hwid, now: NOW })

    expect(result.ok).toBe(true)
  })

  test("a payload that is 100 KB of nonsense is malformed within a reason, not a stack trace", async () => {
    const junk = new TextEncoder().encode("x".repeat(100 * 1024))
    const result = await verifyLease(tokenOf(junk), PUBLIC_KEY, { now: NOW })

    expect(result).toEqual({ ok: false, reason: "malformed" })
  })
})
