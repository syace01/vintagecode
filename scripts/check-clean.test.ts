import { describe, expect, test } from "bun:test"
import { parse } from "./check-clean"

describe("reading git status", () => {
  test("an empty status is no entries", () => {
    expect(parse("")).toEqual([])
    expect(parse("\n")).toEqual([])
  })

  test("a modified file keeps its status and its path", () => {
    expect(parse(" M .gitignore")).toEqual([{ status: "M", path: ".gitignore" }])
  })

  test("an untracked file is marked as one", () => {
    expect(parse("?? docs/weekly.md")).toEqual([{ status: "??", path: "docs/weekly.md" }])
  })

  test("a path with a space survives", () => {
    expect(parse("?? docs/a b.md")).toEqual([{ status: "??", path: "docs/a b.md" }])
  })

  test("several lines are several entries", () => {
    expect(parse(" M a.ts\n?? b.ts\nA  c.ts").map((entry) => entry.path)).toEqual(["a.ts", "b.ts", "c.ts"])
  })
})
