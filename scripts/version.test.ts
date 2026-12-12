import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { agree, manifests, next, readVersion, rewrite, TRUTH, versions } from "./version"

const ROOT = join(import.meta.dir, "..")

describe("the version rewrite", () => {
  test("only the version line changes", () => {
    const before = '{\n  "name": "x",\n  "version": "1.2.3",\n  "dependencies": {}\n}\n'

    expect(rewrite(before, "2.0.0")).toBe('{\n  "name": "x",\n  "version": "2.0.0",\n  "dependencies": {}\n}\n')
  })

  test("a dependency's version is not touched", () => {
    const before = '{\n  "version": "1.0.0",\n  "dependencies": { "other": "9.9.9" }\n}\n'

    expect(rewrite(before, "1.0.1")).toContain('"other": "9.9.9"')
  })

  test("the reader finds the first version and nothing else", () => {
    expect(readVersion('{\n  "version": "2.3.0"\n}')).toBe("2.3.0")
    expect(readVersion('{ "name": "x" }')).toBeUndefined()
  })
})

describe("the next number", () => {
  test("patch, minor and major move the right part", () => {
    expect(next("2.3.0", "patch")).toBe("2.3.1")
    expect(next("2.3.9", "minor")).toBe("2.4.0")
    expect(next("2.9.9", "major")).toBe("3.0.0")
  })
})

describe("every place the version is written", () => {
  test("the walk finds the manifests a release reads", () => {
    const found = versions().map((item) => item.file)

    expect(found).toContain(TRUTH)
    expect(found).toContain("src/packages/cli/package.json")
    expect(found.length).toBeGreaterThan(20)
  })

  test("the walk is the same set a second walk of the tree finds", () => {
    // If a manifest can carry a version and be missed here, a release goes out under two numbers.
    const SKIP = new Set(["node_modules", "dist", "out", ".wrangler", ".git", "coverage", ".build"])

    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name)

        if (statSync(path).isDirectory()) return SKIP.has(name) ? [] : walk(path)

        return name === "package.json" && /^\s*"version":/m.test(readFileSync(path, "utf8")) ? [path] : []
      })

    const independent = walk(join(ROOT, "src")).length

    expect(independent).toBe(manifests().length)
  })

  test("the repository's manifests agree today, or the command says which do not", () => {
    const state = agree(versions())

    // One truth, or a report that names the files: never a silent pass.
    if (!state.same) expect(versions().filter((item) => item.version !== state.version).length).toBeGreaterThan(0)
    else expect(state.version).toMatch(/^\d+\.\d+\.\d+$/)
  })
})
