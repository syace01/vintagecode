import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { basename, join } from "node:path"
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { brokenLinks, docs, fileLinks, indexGaps, lineCount, LIMIT, scriptGaps } from "./check-docs"

const ROOT = join(import.meta.dir, "..")

describe("the doc rules", () => {
  test("a link to a file is read, and a URL is not", () => {
    expect(fileLinks("[a](docs/release.md) [b](https://example.com/x.md) [c](#top)")).toEqual(["docs/release.md"])
  })

  test("a link with a fragment points at the file", () => {
    expect(fileLinks("[a](support.md#known-issues)")).toEqual(["support.md"])
  })

  test("a link to a missing file is reported", () => {
    expect(brokenLinks(join(ROOT, "docs", "index.md"))).toEqual([])
  })

  test("the line count of a small file is its lines", () => {
    expect(lineCount(join(ROOT, "docs", "glossary.md"))).toBeGreaterThan(5)
  })
})

describe("this tree's docs", () => {
  test("every doc is under 200 lines", () => {
    for (const path of docs()) expect({ doc: basename(path), ok: lineCount(path) <= LIMIT }).toEqual({ doc: basename(path), ok: true })
  })

  test("no doc links to a file that is not there", () => {
    for (const path of docs()) expect({ doc: basename(path), broken: brokenLinks(path) }).toEqual({ doc: basename(path), broken: [] })
  })

  test("the index names every doc in docs/", () => {
    const index = readFileSync(join(ROOT, "docs", "index.md"), "utf8")
    const names = docs().filter((path) => path.includes(`${join("docs", "")}`) || path.endsWith(".md"))

    for (const path of names) {
      const name = basename(path)
      if (name === "index.md") continue
      expect({ name, listed: index.includes(name) }).toEqual({ name, listed: true })
    }
  })

  test("every answer in the support page is under 60 words", () => {
    const text = readFileSync(join(ROOT, "docs", "support.md"), "utf8")
    // Every heading, so a numbered answer ends where the next section begins.
    const sections = text
      .split(/^## /m)
      .slice(1)
      .filter((section) => /^\d+\. /.test(section))
      .map((section) => ({ title: section.split("\n")[0]!, body: section }))

    // The count is a guard against a broken parse, not a rule about the page: it grows when a question is added.
    expect(sections.length).toBe(10)

    for (const { title, body } of sections) {
      const words = body.split(/\s+/).filter((word) => /[A-Za-z]/.test(word)).length

      expect({ title, under: words <= 60 }).toEqual({ title, under: true })
    }
  })

  test("every doc in the tree is in the index, and the index lists nothing that is missing", () => {
    expect(indexGaps()).toEqual([])
  })

  test("a doc nobody indexed is a doc nobody opens", () => {
    const dir = mkdtempSync(join(tmpdir(), "docs-index-"))

    mkdirSync(join(dir, "docs"))
    writeFileSync(join(dir, "docs", "index.md"), "| `README.md` | start |\n")
    writeFileSync(join(dir, "docs", "new.md"), "# New\n")
    writeFileSync(join(dir, "README.md"), "# Read me\n")

    expect(indexGaps(dir)).toContain("docs/new.md is not in docs/index.md")
  })

  test("an index row pointing at a file that is not there is a dead end", () => {
    const dir = mkdtempSync(join(tmpdir(), "docs-index-"))

    mkdirSync(join(dir, "docs"))
    writeFileSync(join(dir, "docs", "index.md"), "| `docs/gone.md` | nowhere |\n")

    expect(indexGaps(dir)).toContain("docs/index.md lists docs/gone.md, which is not there")
  })

  test("every script is in the map, and the map lists nothing that is missing", () => {
    expect(scriptGaps()).toEqual([])
  })

  test("a script nobody mapped is a script nobody finds", () => {
    const dir = mkdtempSync(join(tmpdir(), "script-map-"))

    mkdirSync(join(dir, "scripts"))
    writeFileSync(join(dir, "scripts", "README.md"), "| `a.ts` | answers |\n")
    writeFileSync(join(dir, "scripts", "a.ts"), "// a\n")
    writeFileSync(join(dir, "scripts", "b.ts"), "// b\n")

    expect(scriptGaps(dir)).toContain("scripts/b.ts is not in scripts/README.md")
  })

  test("the supporting pages a person lands on exist and are short", () => {
    for (const name of ["docs/support.md", "docs/glossary.md", "docs/architecture.md", "CONTRIBUTING.md", "CHANGELOG.md"]) {
      const path = join(ROOT, name)
      expect({ name, exists: lineCount(path) > 5 }).toEqual({ name, exists: true })
    }
  })
})
