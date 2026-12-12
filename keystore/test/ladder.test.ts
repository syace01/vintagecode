import { describe, expect, test } from "bun:test"
import { ladder, nextStep, parseTiers, TIERS } from "../src/ladder"

describe("the gate ladder", () => {
  test("the three steps pay 24, then 36, then 42, in that order", () => {
    expect(TIERS).toEqual([24, 36, 42])
    expect([1, 2, 3].map((step) => ladder(step).hours)).toEqual([24, 36, 42])
  })

  test("a device that has done no gate is owed the first step", () => {
    expect(ladder(0)).toEqual({ checkpoints: 0, tierMax: 3, hours: 0, nextHours: 24, steps: [24, 36, 42] })
  })

  test("the top of the ladder keeps its hours and offers no fourth step", () => {
    expect(ladder(3)).toMatchObject({ hours: 42, nextHours: 0 })
    // A stored count past the end is clamped, not used to read past the array.
    expect(ladder(9)).toMatchObject({ checkpoints: 3, hours: 42, nextHours: 0 })
  })

  test("a negative or fractional count is folded to something usable", () => {
    expect(ladder(-2).checkpoints).toBe(0)
    expect(ladder(2.7).checkpoints).toBe(2)
  })
})

describe("the next step", () => {
  test("each completed gate moves one step", () => {
    expect([0, 1, 2].map((done) => nextStep(done, false))).toEqual([1, 2, 3])
  })

  test("after the last key expires the ladder starts over at the first step", () => {
    // The top tier was reached, the lease ran out, and the next gate pays 24 hours again.
    expect(nextStep(3, true)).toBe(1)
    expect(nextStep(1, true)).toBe(1)
  })

  test("an expired device never goes past the first step, however many gates it once did", () => {
    expect(nextStep(99, true)).toBe(1)
  })

  test("a fresh key on the same device starts at the first step", () => {
    // A new key means a new row for the device's gate count, so the caller passes 0 — the ladder is per key.
    expect(nextStep(0, false)).toBe(1)
    expect(ladder(nextStep(0, false)).hours).toBe(24)
  })
})

describe("tiers from the environment", () => {
  test("a comma list is read as hours", () => {
    expect(parseTiers("12,24,48")).toEqual([12, 24, 48])
  })

  test("spaces around a value are ignored", () => {
    expect(parseTiers(" 24 , 36 ")).toEqual([24, 36])
  })

  test("a zero, a negative, a fraction of a year or a word is dropped", () => {
    expect(parseTiers("0,-5,24,24.5,100000,abc")).toEqual([24, 24.5])
  })

  test("an empty or unusable setting falls back to 24, 36, 42", () => {
    expect(parseTiers(undefined)).toEqual(TIERS)
    expect(parseTiers("")).toEqual(TIERS)
    expect(parseTiers("abc,0,-1")).toEqual(TIERS)
  })

  test("a shorter ladder still reads right at every step", () => {
    const two = parseTiers("24,36")

    expect(ladder(1, two).nextHours).toBe(36)
    expect(ladder(2, two)).toMatchObject({ hours: 36, nextHours: 0, tierMax: 2 })
  })
})
