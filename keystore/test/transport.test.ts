import { describe, expect, test } from "bun:test"
import worker from "../src/index"

/**
 * What every answer over the wire carries, whatever the route. Measured live on 2026-12-12: the deployed worker sent
 * neither of these, and answered a plain-http request with 200 — which is a stale deploy, not a missing line, but the
 * lines have to be pinned so a redeploy proves them.
 */
const env = {} as never
const call = (url: string) => worker.fetch(new Request(url), env)

describe("the transport a licence travels on", () => {
  test("/health carries HSTS for a year", async () => {
    const response = await call("https://license.test/health")

    expect(response.headers.get("strict-transport-security")).toBe("max-age=31536000; includeSubDomains")
  })

  test("/health carries nosniff", async () => {
    expect((await call("https://license.test/health")).headers.get("x-content-type-options")).toBe("nosniff")
  })

  test("a plain-http request is sent to https, and keeps its path and query", async () => {
    const response = await call("http://license.test/v1/key/VC-ABC?seat=1")

    expect(response.status).toBe(308)
    expect(response.headers.get("location")).toBe("https://license.test/v1/key/VC-ABC?seat=1")
  })

  test("the redirect carries the security headers too", async () => {
    expect((await call("http://license.test/health")).headers.get("strict-transport-security")).toContain("max-age=")
  })

  test("an https request is answered, not redirected", async () => {
    // No database stands behind this call, so `/health` answers 503; what matters is that it answered at all.
    const response = await call("https://license.test/health")

    expect(response.status).not.toBe(308)
    expect(response.headers.get("location")).toBeNull()
  })
})
