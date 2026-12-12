import { describe, expect, test } from "bun:test"
import { audit, RENEW_WITHIN_DAYS, type Probe } from "./check-tls"

const NOW = Date.parse("2026-12-11T00:00:00Z")

const good: Probe = {
  status: 200,
  headers: {
    "content-type": "text/html; charset=utf-8",
    "strict-transport-security": "max-age=31536000; includeSubDomains",
    "content-security-policy": "default-src 'none'",
    "x-content-type-options": "nosniff",
  },
  protocol: "TLSv1.3",
  validTo: "Jun  1 00:00:00 2027 GMT",
}

describe("the daily TLS check", () => {
  test("a site that sends everything right has no problem", () => {
    expect(audit(good, NOW)).toEqual([])
  })

  test("a missing HSTS header is named", () => {
    expect(audit({ ...good, headers: { ...good.headers, "strict-transport-security": undefined } }, NOW)).toContain(
      "no Strict-Transport-Security header",
    )
  })

  test("an HSTS max-age shorter than a week is named", () => {
    const short = { ...good, headers: { ...good.headers, "strict-transport-security": "max-age=600" } }

    expect(audit(short, NOW)).toContain("HSTS max-age too short: max-age=600")
  })

  test("a missing policy or nosniff is named", () => {
    const bare: Probe = { ...good, headers: { "content-type": "text/html" } }
    const problems = audit(bare, NOW)

    expect(problems).toContain("no Content-Security-Policy header")
    expect(problems).toContain("no X-Content-Type-Options: nosniff")
  })

  test("a JSON answer is not asked for a page policy", () => {
    const json: Probe = { ...good, headers: { "content-type": "application/json", "x-content-type-options": "nosniff" } }

    expect(audit(json, NOW)).toContain("no Strict-Transport-Security header")
    expect(audit(json, NOW)).not.toContain("no Content-Security-Policy header")
  })

  test("an error status is a problem", () => {
    expect(audit({ ...good, status: 503 }, NOW)).toContain("status 503")
  })

  test("an older TLS version is named", () => {
    expect(audit({ ...good, protocol: "TLSv1.2" }, NOW)).toContain("TLS is TLSv1.2, not TLSv1.3")
  })

  test("a certificate inside the warning window is named", () => {
    const soon = new Date(NOW + (RENEW_WITHIN_DAYS - 1) * 86_400_000).toUTCString()

    expect(audit({ ...good, validTo: soon }, NOW).some((problem) => problem.startsWith("certificate ends in"))).toBe(
      true,
    )
  })

  test("a certificate with plenty of time left passes", () => {
    const later = new Date(NOW + (RENEW_WITHIN_DAYS + 1) * 86_400_000).toUTCString()

    expect(audit({ ...good, validTo: later }, NOW)).toEqual([])
  })

  test("a lapsed certificate is a negative number of days, not a pass", () => {
    const past = new Date(NOW - 86_400_000).toUTCString()

    expect(audit({ ...good, validTo: past }, NOW)).toContain("certificate ends in -1 day(s)")
  })
})
