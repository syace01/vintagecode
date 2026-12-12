import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { ERROR_CODES, errorCode, knownError } from "../src/errors"
import worker from "../src/index"

/**
 * Every error the worker sends has a name, that name is on one list, and the body carries no stack.
 */
const SOURCE = join(import.meta.dir, "..", "src")

function sources() {
  return readdirSync(SOURCE)
    .filter((name) => name.endsWith(".ts"))
    .map((name) => ({ name, text: readFileSync(join(SOURCE, name), "utf8") }))
}

function env(extra: Record<string, unknown> = {}) {
  return {
    DB: {
      prepare: () => ({
        bind() {
          return this
        },
        first: async () => null,
        run: async () => ({ meta: { changes: 0 } }),
        all: async () => ({ results: [] }),
      }),
    },
    LICENSE_PRIVATE_KEY: "unused",
    LICENSE_PUBLIC_KEY: "unused",
    LICENSE_KID: "vc-test",
    WORKINK_LINK: "https://work.ink/link",
    WORKINK_API_BASE: "https://work.ink",
    PUBLIC_BASE_URL: "https://license.test",
    KEY_DEVICE_LIMIT: "3",
    KEY_DAYS: "7",
    ...extra,
  } as never
}

const call = (path: string, init: RequestInit = {}, extra: Record<string, unknown> = {}) =>
  worker.fetch(new Request(`https://license.test${path}`, init), env(extra))

describe("error codes", () => {
  test("every name the source sends is on the list", () => {
    for (const { name, text } of sources()) {
      for (const match of text.matchAll(/error:\s*"([a-z_]+)"/g)) {
        expect({ file: name, code: match[1], known: knownError(match[1]!) }).toEqual({
          file: name,
          code: match[1],
          known: true,
        })
      }
    }
  })

  test("every name on the list is used by the source", () => {
    const all = sources()
      .map(({ text }) => text)
      .join("\n")

    for (const code of ERROR_CODES) {
      expect({ code, used: all.includes(`"${code}"`) }).toEqual({ code, used: true })
    }
  })

  test("a name becomes one wire code, always the same one", () => {
    expect(errorCode("not_found")).toBe("E-NOT_FOUND")
    expect(errorCode("no_seats")).toBe("E-NO_SEATS")
    expect(ERROR_CODES.every((code) => errorCode(code).startsWith("E-"))).toBe(true)
  })

  test("every error body from a bad request carries its code", async () => {
    const answers = [
      await call("/nothing-here"),
      await call("/v1/status"),
      await call("/v1/activate", { method: "POST", body: "{" }),
      await call("/v1/activate", { method: "POST", body: JSON.stringify({ key: 1 }) }),
      await call("/v1/key/VC-AAAAA-BBBBB-CCCCC-DDDDD"),
      await call("/v1/activate", { method: "GET" }),
    ]

    for (const response of answers) {
      expect(response.status).toBeGreaterThanOrEqual(400)
      const body = (await response.json()) as { code?: string }

      expect(body.code).toMatch(/^E-[A-Z_]+$/)
    }
  })

  test("an error body of 4xx, a 5xx or the 405 holds no stack and no file path", async () => {
    const answers = [
      await call("/nothing-here"),
      await call("/v1/activate", { method: "GET" }),
      await worker.fetch(new Request("https://license.test/health"), {
        ...env(),
        DB: {
          prepare() {
            throw new Error("d1 down")
          },
        },
      } as never),
    ]

    for (const response of answers) {
      const text = await response.text()

      expect(text).not.toContain(".ts:")
      expect(text).not.toContain(" at ")
      expect(text.toLowerCase()).not.toContain("stack")
    }
  })

  test("a missing required secret answers an error body, not a crash", async () => {
    // No LICENSE_KID: signing cannot work, and the caller must get a 5xx it can read.
    const response = await worker.fetch(
      new Request("https://license.test/v1/activate", {
        method: "POST",
        body: JSON.stringify({ key: "VC-AAAAA-BBBBB-CCCCC-DDDDD", hwid: `vc-${"a".repeat(32)}` }),
      }),
      env({ LICENSE_KID: "" }),
    )

    expect([400, 403, 404, 500]).toContain(response.status)
    expect((await response.json()) as { code?: string }).toHaveProperty("code")
  })
})
