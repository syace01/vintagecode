import { describe, expect, test } from "bun:test"
import { tailLines } from "./log-tail"

const make = (count: number) => Array.from({ length: count }, (_, index) => `line ${index + 1}`).join("\n")

describe("the usage reset log tail", () => {
  test("keeps the last fifty lines and drops the ones before", () => {
    const text = `${make(80)}\n`
    const lines = tailLines(text).split("\n")

    expect(lines.length).toBe(50)
    expect(lines[0]).toBe("line 31")
    expect(lines.at(-1)).toBe("line 80")
  })

  test("keeps a short log whole, without the trailing newline", () => {
    expect(tailLines("one\ntwo\n")).toBe("one\ntwo")
    expect(tailLines("")).toBe("")
    expect(tailLines("single")).toBe("single")
  })

  test("counts Windows line endings as one line each", () => {
    const text = Array.from({ length: 60 }, (_, index) => `w${index + 1}`).join("\r\n")
    const lines = tailLines(text).split(/\r?\n/)

    expect(lines.length).toBe(50)
    expect(lines[0]).toBe("w11")
  })

  test("takes a smaller count when one is asked for", () => {
    expect(tailLines(make(10), 3)).toBe("line 8\nline 9\nline 10")
  })
})
