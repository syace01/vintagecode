import { describe, expect, test } from "bun:test"
import { KEY_PAGES, keyPage } from "./key-page"

describe("the provider key pages", () => {
  test("every address is https and on a named host", () => {
    for (const [provider, url] of Object.entries(KEY_PAGES)) {
      expect(url.startsWith("https://"), provider).toBe(true)
      expect(new URL(url).hostname).toInclude(".")
    }
  })

  test("a name on screen finds its page", () => {
    expect(keyPage("OpenAI")).toBe("https://platform.openai.com/api-keys")
    expect(keyPage("Anthropic")).toBe("https://console.anthropic.com/settings/keys")
    expect(keyPage("Open Router")).toBe("https://openrouter.ai/keys")
    expect(keyPage("deepseek")).toBe("https://platform.deepseek.com/api_keys")
  })

  test("a plan suffix still finds the base provider", () => {
    expect(keyPage("openai-token-plan")).toBe("https://platform.openai.com/api-keys")
  })

  test("an unknown provider gets no link", () => {
    expect(keyPage("Some Local Box")).toBeUndefined()
    expect(keyPage("")).toBeUndefined()
  })
})
