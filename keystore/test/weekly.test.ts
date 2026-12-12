import { describe, expect, test } from "bun:test"
import { countByWeek, weekLabel, weekStart } from "../src/weekly"

// Monday 2026-12-07, 00:00 UTC. Every case below hangs off this Monday.
const MONDAY = Date.UTC(2026, 11, 7)
const HOUR = 3_600_000
const DAY = 86_400_000

describe("the week a key belongs to", () => {
  test("Monday midnight starts its own week", () => {
    expect(weekLabel(weekStart(MONDAY))).toBe("2026-12-07")
  })

  test("Sunday 23:59 is still the week that began on Monday", () => {
    expect(weekLabel(weekStart(MONDAY + 7 * DAY - 60_000))).toBe("2026-12-07")
  })

  test("the next Monday opens a new week", () => {
    expect(weekLabel(weekStart(MONDAY + 7 * DAY))).toBe("2026-12-14")
  })
})

describe("the weekly count", () => {
  test("keys in one week are one row", () => {
    expect(countByWeek([MONDAY, MONDAY + HOUR, MONDAY + 3 * DAY])).toEqual([{ week: "2026-12-07", keys: 3 }])
  })

  test("the newest week comes first, whatever order the times arrive in", () => {
    const rows = countByWeek([MONDAY, MONDAY + 7 * DAY, MONDAY + 8 * DAY])
    expect(rows.map((row) => row.week)).toEqual(["2026-12-14", "2026-12-07"])
    expect(rows.map((row) => row.keys)).toEqual([2, 1])
  })

  test("no key is an empty list, not a zero row", () => {
    expect(countByWeek([])).toEqual([])
  })

  test("a broken or missing time is dropped", () => {
    expect(countByWeek([Number.NaN, 0, -1, MONDAY])).toEqual([{ week: "2026-12-07", keys: 1 }])
  })

  test("the limit keeps the newest weeks and drops the rest", () => {
    const times = [MONDAY, MONDAY + 7 * DAY, MONDAY + 14 * DAY]
    expect(countByWeek(times, 2).map((row) => row.week)).toEqual(["2026-12-21", "2026-12-14"])
  })

  test("a limit of zero means every week that holds a key", () => {
    const times = Array.from({ length: 20 }, (_, week) => MONDAY + week * 7 * DAY)
    expect(countByWeek(times, 0)).toHaveLength(20)
  })
})
