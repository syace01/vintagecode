import { describe, expect, test } from "bun:test"
import { markPaletteHintShown, paletteHintDue } from "./palette-hint-state"

function fake(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))

  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  }
}

describe("the palette hint", () => {
  test("is due on a fresh machine", () => {
    expect(paletteHintDue(fake())).toBe(true)
  })

  test("is not due once it has been shown", () => {
    const storage = fake()

    markPaletteHintShown(storage)
    expect(paletteHintDue(storage)).toBe(false)
  })

  test("a stored flag from another value still counts as not shown", () => {
    expect(paletteHintDue(fake({ "hints.palette": "0" }))).toBe(true)
  })

  test("a storage that throws shows the hint once, not on every start", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked")
      },
      setItem: () => {
        throw new Error("blocked")
      },
    }

    expect(paletteHintDue(broken)).toBe(false)
    expect(() => markPaletteHintShown(broken)).not.toThrow()
  })
})
