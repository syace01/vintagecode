import { describe, expect, test } from "bun:test"
import { MAX_BODY_BYTES, readJsonBody } from "../src/body"

function post(body: string, headers: Record<string, string> = {}) {
  return new Request("https://keys.local/v1/activate", { method: "POST", body, headers })
}

describe("a JSON body", () => {
  test("a small object is read", async () => {
    const result = await readJsonBody(post(JSON.stringify({ key: "VC-ABCDE-FGHIJ-KLMNO", hwid: "vc-0123" })))

    expect(result).toEqual({ ok: true, value: { key: "VC-ABCDE-FGHIJ-KLMNO", hwid: "vc-0123" } })
  })

  test("the limit is 4 KB", () => {
    expect(MAX_BODY_BYTES).toBe(4 * 1024)
  })

  test("a body of exactly the limit is still read", async () => {
    // `{"pad":"` is 8 characters and `"}` is 2, so the padding fills the rest exactly.
    const value = { pad: "x".repeat(MAX_BODY_BYTES - 10) }
    const text = JSON.stringify(value)

    expect(text.length).toBe(MAX_BODY_BYTES)
    expect((await readJsonBody(post(text))).ok).toBe(true)
  })

  test("a body one byte over the limit is refused with 413", async () => {
    const text = JSON.stringify({ pad: "x".repeat(MAX_BODY_BYTES) })

    expect(await readJsonBody(post(text))).toEqual({ ok: false, status: 413, error: "too_large" })
  })

  test("a declared length over the limit is refused without reading the body", async () => {
    const result = await readJsonBody(post("{}", { "content-length": String(MAX_BODY_BYTES + 1) }))

    expect(result).toEqual({ ok: false, status: 413, error: "too_large" })
  })

  test("a 1 MB body is refused with 413", async () => {
    const text = JSON.stringify({ pad: "x".repeat(1024 * 1024) })

    expect(await readJsonBody(post(text))).toEqual({ ok: false, status: 413, error: "too_large" })
  })

  test("JSON that does not parse is a 400, not a crash", async () => {
    expect(await readJsonBody(post("{not json"))).toEqual({ ok: false, status: 400, error: "bad_request" })
    expect(await readJsonBody(post(""))).toEqual({ ok: false, status: 400, error: "bad_request" })
  })

  test("a character beyond ASCII counts as its bytes", async () => {
    // 2,000 four-byte characters are 8,000 bytes: over the limit, though the string is shorter than 4,096.
    const text = JSON.stringify({ pad: "😀".repeat(2_000) })

    expect(await readJsonBody(post(text))).toEqual({ ok: false, status: 413, error: "too_large" })
  })
})
