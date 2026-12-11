// The gate shows nothing it did not read from the English dictionary, and a key that is missing
// from that dictionary renders as nothing at all: `language.t()` answers undefined and the card
// goes blank in that spot. Nothing else catches that, because a typo in a key string is valid
// TypeScript. So read both files and compare the keys the gate asks for with the keys the
// dictionary holds.
//
// The files are read as text on purpose: the dictionary lives in the app package, which the
// desktop package already depends on at build time, and importing it here would pull the whole
// language provider into a unit test for a string list.

import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"

const here = import.meta.dir

const gate = readFileSync(`${here}/gate.tsx`, "utf8")
const dictionary = readFileSync(`${here}/../../../../app/src/runtime/i18n/en.ts`, "utf8")

function usedKeys(source: string): string[] {
  const keys = new Set<string>()
  // `language.t("license.x")` and `language.t("license.x", { ... })` both land here.
  for (const match of source.matchAll(/language\.t\("([^"]+)"/g)) keys.add(match[1]!)
  return [...keys].sort()
}

function definedKeys(source: string): Set<string> {
  const keys = new Set<string>()
  for (const match of source.matchAll(/^ {2}"([^"]+)":/gm)) keys.add(match[1]!)
  return keys
}

describe("gate strings", () => {
  test("the gate asks for strings, not for raw text", () => {
    const used = usedKeys(gate)

    expect(used.length).toBeGreaterThan(20)
    // Every gate string is a `license.` key, so the translator edits one set in one place.
    expect(used.every((key) => key.startsWith("license."))).toBe(true)
  })

  test("every gate key exists in the English dictionary", () => {
    const defined = definedKeys(dictionary)
    const missing = usedKeys(gate).filter((key) => !defined.has(key))

    expect(missing).toEqual([])
  })

  test("the gate writes no sentence of its own into a signal", () => {
    // A sentence passed straight to setError or setNotice would never reach a translator.
    expect(gate.match(/set(?:Error|Notice)\(\s*["'`][A-Za-z]/g) ?? []).toEqual([])
  })
})
