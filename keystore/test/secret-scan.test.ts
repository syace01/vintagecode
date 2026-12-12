import { describe, expect, test } from "bun:test"
import { findSecrets } from "../src/secret-scan"

describe("secret scan", () => {
  test("names a pasted private key", () => {
    expect(findSecrets("const k = \"-----BEGIN PRIVATE KEY-----\"")).toEqual(["private key"])
  })

  test("names a provider key and a bearer token", () => {
    expect(findSecrets("sk-proj-abcdefghijklmnopqrstuv")).toEqual(["provider key"])
    expect(findSecrets("Authorization: Bearer abcdefghijklmnopqrstuvwx")).toEqual(["bearer token"])
  })

  test("names a licence key", () => {
    expect(findSecrets("VC-AAAAA-BBBBB-CCCCC-DDDDD")).toEqual(["licence key"])
  })

  test("a clean bundle passes", () => {
    const clean = [
      "const key = env.LICENSE_PRIVATE_KEY",
      "const kid = env.LICENSE_KID",
      "const shape = /^vc-[a-f0-9]{32}$/",
      "const keyShape = /^\\/v1\\/key\\/([A-Za-z0-9-]{4,64})$/",
    ].join("\n")

    expect(findSecrets(clean)).toEqual([])
  })

  test("a rule fires once even when the text repeats the shape", () => {
    // The rules are not global, so a second match cannot leave `lastIndex` set for the next call.
    expect(findSecrets("sk-abcdefghijklmnop sk-qrstuvwxyzabcdef")).toEqual(["provider key"])
  })
})
