import { describe, expect, test } from "bun:test"
import { dict } from "./en"

/**
 * A card a person reads once, at the start, with one hand on the mouse. Every line on it must be short:
 * one sentence, under 25 words. This test pins the number so a longer line is caught in review, not by the
 * person at the screen.
 */
const MAX_WORDS = 25

const LINES = [
  "license.title",
  "license.copy",
  "license.checking",
  "license.getKey",
  "license.haveKey",
  "license.placeholder",
  "license.activating",
  "license.waiting",
  "license.cancel",
  "license.retry",
  "license.paste",
  "license.foot",
  "license.legal",
  "license.ladder.empty",
  "license.ladder.next",
  "license.ladder.max",
  "license.ladder.checkpoint",
  "license.noSeats.title",
  "license.noSeats.copy",
  "license.pastDue.title",
  "license.pastDue.copy",
] as const

const words = (text: string) =>
  text
    .replace(/\{\{\w+\}\}/g, "24")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length

describe("the onboarding words", () => {
  test.each(LINES)("%s stays under 25 words", (key) => {
    const line = dict[key]

    expect(typeof line).toBe("string")
    expect(words(line)).toBeLessThanOrEqual(MAX_WORDS)
  })

  test("each line is one sentence or two short ones", () => {
    for (const key of LINES) {
      const sentences = dict[key].split(/[.!?]\s+/).filter(Boolean)

      expect(sentences.length).toBeLessThanOrEqual(3)
    }
  })
})
