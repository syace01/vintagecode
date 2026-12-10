import { describe, expect, test } from "bun:test"
import { verifyLease } from "../../src/packages/desktop/src/renderer/license/verify"
import { ladder, nextStep } from "../src/ladder"
import { signLease, toBase64Url } from "../src/lease"

const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair
const publicKey = Buffer.from(new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey))).toString("base64")
const privateKey = Buffer.from(new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey))).toString("base64")

const claims = {
  v: 1 as const,
  kid: "vc-test",
  hwid: "vc-0123456789abcdef",
  plan: "free-24h",
  iat: Math.floor(Date.now() / 1000),
  exp: Math.floor(Date.now() / 1000) + 3600,
  jti: crypto.randomUUID(),
}

describe("lease", () => {
  test("the desktop verifier accepts what the worker signs", async () => {
    const lease = await signLease(privateKey, claims)
    const result = await verifyLease(lease, publicKey, { hwid: claims.hwid })

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.claims.plan).toBe("free-24h")
  })

  test("another device id is refused", async () => {
    const lease = await signLease(privateKey, claims)
    const result = await verifyLease(lease, publicKey, { hwid: "vc-ffffffffffffffff" })

    expect(result).toEqual({ ok: false, reason: "device" })
  })

  test("an expired lease is refused", async () => {
    const lease = await signLease(privateKey, { ...claims, exp: Math.floor(Date.now() / 1000) - 1 })
    const result = await verifyLease(lease, publicKey, { hwid: claims.hwid })

    expect(result).toEqual({ ok: false, reason: "expired" })
  })

  test("a changed payload breaks the signature", async () => {
    const lease = await signLease(privateKey, claims)
    const [payload, signature] = lease.split(".")
    const forged = JSON.parse(Buffer.from(payload!, "base64url").toString("utf8"))
    forged.plan = "free-9999h"
    const tampered = `${toBase64Url(new TextEncoder().encode(JSON.stringify(forged)))}.${signature}`

    expect(await verifyLease(tampered, publicKey, { hwid: claims.hwid })).toEqual({ ok: false, reason: "signature" })
  })
})

describe("ladder", () => {
  test("each gate grows the key, and the last tier stops", () => {
    expect(ladder(0)).toMatchObject({ checkpoints: 0, hours: 0, nextHours: 24 })
    expect(ladder(1)).toMatchObject({ checkpoints: 1, hours: 24, nextHours: 36 })
    expect(ladder(2)).toMatchObject({ checkpoints: 2, hours: 36, nextHours: 42 })
    expect(ladder(9)).toMatchObject({ checkpoints: 3, hours: 42, nextHours: 0 })
  })

  test("a live key grows, an expired one starts over at 24h", () => {
    expect(nextStep(1, false)).toBe(2)
    expect(nextStep(3, false)).toBe(3)
    expect(nextStep(3, true)).toBe(1)
  })
})
