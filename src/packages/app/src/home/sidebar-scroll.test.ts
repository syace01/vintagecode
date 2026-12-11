import { describe, expect, test } from "bun:test"
import { cancelHomeScrollTop, homeScrollTop, saveHomeScrollTop, scheduleHomeScrollTop } from "./sidebar-scroll"

function fake(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))

  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  }
}

describe("the home scroll offset", () => {
  test("starts at the top when nothing is stored", () => {
    expect(homeScrollTop(fake())).toBe(0)
  })

  test("comes back as a whole number", () => {
    saveHomeScrollTop(184.7, fake())

    const storage = fake()

    saveHomeScrollTop(184.7, storage)
    expect(homeScrollTop(storage)).toBe(184)
  })

  test("ignores a value that is not a number", () => {
    expect(homeScrollTop(fake({ "home.scrollTop": "down a bit" }))).toBe(0)
    expect(homeScrollTop(fake({ "home.scrollTop": "-40" }))).toBe(0)
    expect(homeScrollTop(fake({ "home.scrollTop": "NaN" }))).toBe(0)
  })

  test("does not write a bad offset", () => {
    const storage = fake()

    saveHomeScrollTop(Number.NaN, storage)
    saveHomeScrollTop(-12, storage)
    expect(storage.values.size).toBe(0)
  })

  test("a storage that throws does not stop the app", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked")
      },
      setItem: () => {
        throw new Error("blocked")
      },
    }

    expect(homeScrollTop(broken)).toBe(0)
    expect(() => saveHomeScrollTop(80, broken)).not.toThrow()
  })

  test("a wheel gesture writes once, after it pauses", async () => {
    const storage = fake()

    scheduleHomeScrollTop(10, storage)
    scheduleHomeScrollTop(90, storage)
    scheduleHomeScrollTop(180, storage)
    expect(storage.values.size).toBe(0)

    await new Promise((resolve) => setTimeout(resolve, 400))

    expect(homeScrollTop(storage)).toBe(180)
    cancelHomeScrollTop()
  })
})
