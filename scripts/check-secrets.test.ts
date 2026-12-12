import { describe, expect, test } from "bun:test"
import { PATTERNS } from "./secrets-patterns"

const matches = (text: string) => PATTERNS.filter(({ pattern }) => pattern.test(text)).map(({ name }) => name)

describe("what the secret scan calls a secret", () => {
  test("a provider key is one", () => {
    expect(matches("const key = 'sk-proj-AbCdEfGhIjKlMnOpQrStUvWxYz012345'")).toEqual(["provider key"])
  })

  test("a css class run is not, though it holds `sk-`", () => {
    // The packed scan found this in an icon stylesheet: `erilog-sk-prompt-output`. It held a word boundary before `sk-`.
    expect(matches("erilog-sk-prompt-output|erilog-sk-prompt-reset|erilog-sk-reg")).toEqual([])
  })

  test("a private key header is one", () => {
    expect(matches("-----BEGIN RSA PRIVATE KEY-----")).toEqual(["private key"])
  })

  test("a github token is one", () => {
    expect(matches("ghp_A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8")).toEqual(["github token"])
  })

  test("an aws key is one", () => {
    expect(matches("AKIAIOSFODNN7EXAMPLE")).toEqual(["aws key"])
  })

  test("a license key with no digit in it is the field's own placeholder", () => {
    expect(matches("VC-XXXXX-XXXXX-XXXXX-XXXXX")).toEqual([])
  })
})
