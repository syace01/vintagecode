import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { defaultSettings } from "./model"

/**
 * A provider key belongs to the server's own credential file, never to this settings file. These two tests
 * are the guard: one reads the defaults, the other reads the key card's log call.
 */
const SECRET = /api[-_]?key|apikey|secret|bearer/i

function fieldNames(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) return [prefix]

  return Object.entries(value).flatMap(([key, inner]) => fieldNames(inner, prefix ? `${prefix}.${key}` : key))
}

describe("the settings file", () => {
  test("holds no field that could carry a provider key", () => {
    const names = fieldNames(defaultSettings).filter((name) => SECRET.test(name))

    expect(names).toEqual([])
  })

  test("its text carries no key-shaped value", () => {
    expect(JSON.stringify(defaultSettings)).not.toMatch(/sk-[A-Za-z0-9_-]{16,}/)
    expect(JSON.stringify(defaultSettings)).not.toMatch(SECRET)
  })
})

describe("the key card log line", () => {
  test("sends a code and a sentence, never the key that was typed", () => {
    const source = readFileSync(join(import.meta.dir, "../../../desktop/src/renderer/license/gate.tsx"), "utf8")
    const calls = [...source.matchAll(/logGateError\(([^)]*)\)/g)].map((match) => match[1] ?? "")

    expect(calls.length).toBeGreaterThan(0)

    for (const args of calls) {
      expect(args).not.toInclude("input()")
      expect(args).not.toInclude("attempted")
      expect(args).not.toInclude("value")
    }
  })
})
