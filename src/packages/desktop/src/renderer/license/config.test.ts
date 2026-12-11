import { describe, expect, test } from "bun:test"
import {
  CLAIM_POLL_MS,
  CLAIM_TIMEOUT_MS,
  CLAIM_URL,
  GATE_START,
  LICENSE_KID,
  LICENSE_URL,
  SITE_URL,
  STATUS_URL,
} from "./config"

describe("license config", () => {
  test("the base url never ends with a slash", () => {
    expect(LICENSE_URL.endsWith("/")).toBe(false)
  })

  test("the site url is https and never ends with a slash", () => {
    expect(SITE_URL.startsWith("https://")).toBe(true)
    expect(SITE_URL.endsWith("/")).toBe(false)
  })

  test("the gate url percent-encodes the uid", () => {
    expect(GATE_START("vc a/b")).toBe(`${LICENSE_URL}/v1/gate/workink/start?uid=vc%20a%2Fb`)
  })

  test("claim and status send the same uid", () => {
    const uid = "vc-751d9d6415b442d2b18399bd3cd672d7"

    expect(CLAIM_URL(uid)).toContain(`uid=${uid}`)
    expect(STATUS_URL(uid)).toContain(`uid=${uid}`)
  })

  test("the key id looks like the one the worker prints", () => {
    expect(LICENSE_KID).toMatch(/^vc-[a-z0-9]{8}$/)
  })

  test("the poll is at least one second and at most ten", () => {
    expect(CLAIM_POLL_MS).toBeGreaterThanOrEqual(1000)
    expect(CLAIM_POLL_MS).toBeLessThanOrEqual(10_000)
  })

  test("the timeout fits the poll and stays under thirty minutes", () => {
    expect(CLAIM_TIMEOUT_MS).toBeGreaterThan(CLAIM_POLL_MS)
    expect(CLAIM_TIMEOUT_MS).toBeLessThan(30 * 60 * 1000)
  })
})
