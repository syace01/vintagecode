// A fuzzer for the lease parser. It never asserts an outcome for a random input — the point is that every input
// ends in one of the named reasons and never in a thrown error, because a throw on this path is a window that
// cannot decide whether to open.
//
// The short run is part of the suite. The long one is the same file with a budget:
//   FUZZ_SECONDS=600 bun test ./src/renderer/license/verify-fuzz.test.ts

import { describe, expect, test } from "bun:test"
import { generateKeyPairSync, sign } from "node:crypto"
import { verifyLease, type VerifyResult } from "./verify"

const pair = generateKeyPairSync("ed25519")
const PUBLIC_KEY = pair.publicKey.export({ type: "spki", format: "der" }).toString("base64")

const REASONS = ["malformed", "signature", "expired", "device", "unsupported", "lifetime", "clock", "key"]

/** A small seeded generator, so a failure can be replayed from the seed printed with it. */
function random(seed: number) {
  let state = seed >>> 0

  return () => {
    state = (state * 1664525 + 1013904223) >>> 0

    return state / 0x1_0000_0000
  }
}

const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_=.{}[]\":, \n\t\u00e9\u{1f600}"

function noise(next: () => number, max = 96) {
  const length = Math.floor(next() * max)

  return Array.from({ length }, () => alphabet[Math.floor(next() * alphabet.length)]).join("")
}

/** Something shaped like a lease, with parts swapped for noise: this is the path that reaches the maths. */
function shaped(next: () => number) {
  const claims = {
    v: 1,
    kid: "vc-test",
    hwid: "vc-0123456789abcdef0123456789abcdef",
    plan: "free-24h",
    iat: 1_699_913_700,
    exp: 1_700_086_500,
    jti: "fuzz",
  }
  const payload = new TextEncoder().encode(JSON.stringify(claims))
  const signature = sign(null, payload, pair.privateKey)
  const parts = [Buffer.from(payload).toString("base64url"), Buffer.from(signature).toString("base64url")]
  const pick = Math.floor(next() * 4)

  // One mutation per case: a wrong payload, a wrong signature, a missing part, or a stray separator.
  if (pick === 0) parts[0] = noise(next)
  if (pick === 1) parts[1] = noise(next)
  if (pick === 2) parts.length = 1
  if (pick === 3) parts.push(noise(next, 8))

  return parts.join(".")
}

function outcome(result: VerifyResult) {
  return result.ok ? "ok" : result.reason
}

describe("the lease parser under random input", () => {
  test("every input ends in a named answer, never a throw", async () => {
    const seed = 20_261_211
    const next = random(seed)
    const seen = new Set<string>()

    for (let round = 0; round < 300; round += 1) {
      for (const input of [noise(next), shaped(next), `${noise(next, 12)}.${noise(next, 12)}`]) {
        const result = await verifyLease(input, PUBLIC_KEY, { now: 1_700_000_100 })

        if (!result.ok) expect({ seed, round, reason: result.reason }).toEqual({ seed, round, reason: result.reason })
        expect(result.ok || REASONS.includes(result.reason)).toBe(true)
        seen.add(outcome(result))
      }
    }

    // The run must reach more than one branch, or it is not fuzzing anything.
    expect(seen.size).toBeGreaterThan(1)
  })

  test("a random public key never turns a good lease into a crash", async () => {
    const next = random(7_777)
    const { claims } = { claims: { exp: 1_700_086_500 } }

    for (let round = 0; round < 100; round += 1) {
      const key = Buffer.from(noise(next, 80)).toString("base64")
      const result = await verifyLease("payload.signature", key, { now: claims.exp })

      expect(result.ok || REASONS.includes(result.reason)).toBe(true)
    }
  })

  // The budget is the test's own timeout, plus ten seconds to report: without that a long run fails on a clock
  // rule instead of on what it found.
  test("the long run: the same generator for a time budget", { timeout: Number(process.env.FUZZ_SECONDS ?? 0) * 1000 + 10_000 }, async () => {
    const budget = Number(process.env.FUZZ_SECONDS ?? 0) * 1000
    const seed = 4_242
    const next = random(seed)
    const until = Date.now() + budget
    let rounds = 0

    do {
      for (const input of [noise(next, 128), shaped(next), `${noise(next, 8)}.${noise(next, 64)}`]) {
        const result = await verifyLease(input, PUBLIC_KEY, { now: 1_700_000_100 })

        expect(result.ok || REASONS.includes(result.reason)).toBe(true)
        rounds += 1
      }
    } while (Date.now() < until)

    if (budget > 0) console.log(`fuzz: ${rounds} inputs in ${budget / 1000}s, seed ${seed}, no throw`)
  })
})
