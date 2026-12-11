import { describe, expect, test } from "bun:test"
import { errorDescriptionKey, errorStatus } from "./description"

describe("error description", () => {
  test("describes local server startup errors", () => {
    expect(errorDescriptionKey(Object.assign(new Error("migration failed"), { localServerStartup: true }))).toBe(
      "error.page.description.localServerStartup",
    )
  })

  test.each([new Error("unknown"), Object.assign(new Error("unknown"), { localServerStartup: false })])(
    "uses the generic description for other errors",
    (error) => {
      expect(errorDescriptionKey(error)).toBe("error.page.description")
    },
  )

  test("a provider 401 has its own sentence", () => {
    expect(errorDescriptionKey({ name: "APIError", data: { statusCode: 401 } })).toBe(
      "error.page.description.unauthorized",
    )
  })

  test("a provider 429 has its own sentence, not the same one as a 401", () => {
    expect(errorDescriptionKey({ status: 429 })).toBe("error.page.description.rateLimited")
  })

  test("a request that never arrived says the network is not reachable", () => {
    expect(errorDescriptionKey(new TypeError("fetch failed"))).toBe("error.page.description.offline")
    expect(errorDescriptionKey(Object.assign(new Error("connect"), { code: "ENOTFOUND" }))).toBe(
      "error.page.description.offline",
    )
    expect(errorDescriptionKey({ status: 200, cause: { code: "ECONNREFUSED" } })).toBe("error.page.description.status")
  })

  test("a plain error with no network code keeps the generic sentence", () => {
    expect(errorDescriptionKey(new Error("the cable is red"))).toBe("error.page.description")
  })

  test("another status keeps the plain status line", () => {
    expect(errorDescriptionKey({ status: 502 })).toBe("error.page.description.status")
  })
})

describe("error status", () => {
  test.each([
    [new Error("UnexpectedStatus", { cause: { status: 502 } }), 502],
    [{ name: "APIError", data: { statusCode: 401 } }, 401],
  ])("finds status codes in an error cause or structured data", (error, status) => {
    expect(errorStatus(error)).toBe(status)
  })

  test("ignores invalid and circular status values", () => {
    const error: { status: number; cause?: unknown } = { status: 99 }
    error.cause = error
    expect(errorStatus(error)).toBeUndefined()
  })
})
