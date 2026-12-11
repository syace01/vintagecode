import { describe, expect, test } from "bun:test"
import { holdsSecret, redactSecrets } from "./redact"

describe("redacting a secret", () => {
  test("a provider key loses its body", () => {
    expect(redactSecrets("using sk-proj-abcdefghijklmnop1234 now")).toBe("using sk-*** now")
    expect(redactSecrets("sk-ant-api03-AAAAbbbbCCCC")).toBe("sk-***")
  })

  test("a bearer token loses its body", () => {
    expect(redactSecrets("Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig")).toBe("Authorization: Bearer ***")
  })

  test("a license key loses its groups", () => {
    expect(redactSecrets("key VC-ABCDE-FGHIJ-KLMNO rejected")).toBe("key VC-*** rejected")
  })

  test("a long hex string is not printed", () => {
    expect(redactSecrets("device 8f14e45fceea167a5a36dedd4bea2543 ready")).toBe("device <hex> ready")
    expect(redactSecrets("a".repeat(40))).toBe("<hex>")
  })

  test("a device id is hidden, because it names one machine", () => {
    expect(redactSecrets("device vc-0123456789abcdef0123456789abcdef ready")).toBe("device vc-*** ready")
    // The license key shape starts with VC- in capitals and has groups, so it keeps its own rule.
    expect(redactSecrets("key VC-ABCDE-FGHIJ-KLMNO")).toBe("key VC-***")
  })

  test("a device id does not raise the paste warning", () => {
    // A person may paste a device id on purpose to ask for support; it is not a key.
    expect(holdsSecret("my device is vc-0123456789abcdef0123456789abcdef")).toBe(false)
  })

  test("plain words and short hex stay as they are", () => {
    const line = "route http://127.0.0.1:40000 started in 120 ms"

    expect(redactSecrets(line)).toBe(line)
    expect(redactSecrets("commit 4e52c86")).toBe("commit 4e52c86")
  })

  test("every rule leaves no secret behind", () => {
    const text = "sk-proj-abcdefghijklmnop1234 Bearer eyJhbGciOiJIUzI1NiJ9 VC-ABCDE-FGHIJ-KLMNO 8f14e45fceea167a5a36dedd4bea2543"
    const clean = redactSecrets(text)

    expect(clean).not.toInclude("abcdefghijklmnop1234")
    expect(clean).not.toInclude("eyJhbGciOiJIUzI1NiJ9")
    expect(clean).not.toInclude("FGHIJ")
    expect(clean).not.toInclude("8f14e45fceea167a5a36dedd4bea2543")
  })

  test("the same test tells whether a text holds one", () => {
    expect(holdsSecret("my key is sk-proj-abcdefghijklmnop1234")).toBe(true)
    expect(holdsSecret("nothing to see here")).toBe(false)
    // The first call must not leave the pattern in a state that hides the second.
    expect(holdsSecret("again sk-proj-abcdefghijklmnop1234")).toBe(true)
  })
})
