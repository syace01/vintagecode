// The gate shows nothing it did not read from the English dictionary, and a key that is missing
// from that dictionary renders as nothing at all: `language.t()` answers undefined and the card
// goes blank in that spot. Nothing else catches that, because a typo in a key string is valid
// TypeScript. So read the files and compare the keys they ask for with the keys the dictionary
// holds.
//
// Every file in this folder is read, not just gate.tsx, so a card split into more components keeps
// the guard. Test files are skipped: a test may name a key on purpose to check its own helper.
//
// The files are read as text on purpose: the dictionary lives in the app package, which the
// desktop package already depends on at build time, and importing it here would pull the whole
// language provider into a unit test for a string list.

import { describe, expect, test } from "bun:test"
import { readFileSync, readdirSync } from "node:fs"

const here = import.meta.dir

const sources = readdirSync(here)
  .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
  .map((name) => ({ name, text: readFileSync(`${here}/${name}`, "utf8") }))

const dictionary = readFileSync(`${here}/../../../../app/src/runtime/i18n/en.ts`, "utf8")

// A key is a quoted literal, single or double: prettier writes double, but a hand edit can differ,
// and a key the reader cannot see is a key the guard cannot check.
function usedKeys(text: string): string[] {
  const keys = new Set<string>()
  // `language.t("license.x")` and `language.t("license.x", { ... })` both land here.
  for (const match of text.matchAll(/language\.t\(\s*["']([^"']+)["']/g)) keys.add(match[1]!)
  return [...keys].sort()
}

function definedKeys(text: string): Set<string> {
  const keys = new Set<string>()
  for (const match of text.matchAll(/^ {2}["']([^"']+)["']:/gm)) keys.add(match[1]!)
  return keys
}

const used = [...new Set(sources.flatMap((file) => usedKeys(file.text)))].sort()
const defined = definedKeys(dictionary)

describe("gate strings", () => {
  test("the licence folder is the folder that was read", () => {
    // A path change that leaves the list empty would make every case below pass for nothing.
    expect(sources.map((file) => file.name)).toContain("gate.tsx")
  })

  test("the gate asks for strings, not for raw text", () => {
    expect(used.length).toBeGreaterThan(20)
    // Every gate string is a `license.` key, so the translator edits one set in one place.
    expect(used.filter((key) => !key.startsWith("license."))).toEqual([])
  })

  test("every gate key exists in the English dictionary", () => {
    // A dictionary the reader cannot parse would report every key as missing; this says which
    // happened.
    expect(defined.size).toBeGreaterThan(100)
    expect(used.filter((key) => !defined.has(key))).toEqual([])
  })

  test("the gate writes no sentence of its own into a signal", () => {
    // A sentence passed straight to setError or setNotice would never reach a translator.
    const offenders = sources.flatMap((file) => [
      ...(file.text.match(/set(?:Error|Notice)\(\s*["'`][A-Za-z]/g) ?? []).map((hit) => `${file.name}: ${hit}`),
    ])

    expect(offenders).toEqual([])
  })
})
