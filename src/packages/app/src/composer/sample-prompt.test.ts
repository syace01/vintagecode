import { describe, expect, test } from "bun:test"
import { SAMPLE_PROMPTS, samplePrompt } from "./sample-prompt"

describe("the sample prompt", () => {
  test("is a short request with no placeholder text left in it", () => {
    for (const prompt of SAMPLE_PROMPTS) {
      expect(prompt.length).toBeGreaterThan(8)
      expect(prompt.length).toBeLessThan(40)
      expect(prompt).not.toInclude("{{")
      expect(prompt.trim()).toBe(prompt)
    }
  })

  test("stays the same all day and moves on the next day", () => {
    expect(samplePrompt(new Date(2026, 5, 10, 9, 0))).toBe(samplePrompt(new Date(2026, 5, 10, 22, 30)))
    expect(samplePrompt(new Date(2026, 5, 10))).not.toBe(samplePrompt(new Date(2026, 5, 11)))
  })

  test("visits every example before it repeats", () => {
    const seen = new Set<string>()

    for (let day = 0; day < SAMPLE_PROMPTS.length; day++) {
      seen.add(samplePrompt(new Date(2026, 0, 1 + day)))
    }

    expect(seen.size).toBe(SAMPLE_PROMPTS.length)
  })
})
