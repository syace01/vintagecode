/**
 * The docs, checked as files.
 *
 * Two things go wrong with docs and both are cheap to catch: one grows past the length a person will read, and one links
 * to a file that was renamed. A dead link in a support page is a dead end for the person who needs it most.
 *
 * Run: bun scripts/check-docs.ts
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, relative } from "node:path"

const ROOT = join(import.meta.dir, "..")

export const LIMIT = 200

/** The docs a person is meant to read, with the folder that their relative links resolve from. */
export function docs(dir = ROOT): string[] {
  const fixed = [
    "README.md",
    "TASKS.md",
    "MISSION.md",
    "CONTRIBUTING.md",
    "CHANGELOG.md",
    "NOTICE.md",
    "PRIVACY.md",
    "docs/index.md",
  ]

  return [
    ...fixed.map((name) => join(dir, name)),
    ...readdirSync(join(dir, "docs"))
      .filter((name) => name.endsWith(".md"))
      .map((name) => join(dir, "docs", name)),
  ].filter((path) => existsSync(path))
}

export function lineCount(path: string) {
  return readFileSync(path, "utf8").split("\n").length
}

/** Links to another file in the tree: `docs/release.md`, `../README.md`, `(./x.md)`. URLs are not files. */
export function fileLinks(text: string) {
  return [...text.matchAll(/\]\(([^)\s#]+\.md)(?:#[^)\s]*)?\)/g)].map((match) => match[1]!).filter((link) => !/^[a-z]+:/i.test(link))
}

/**
 * The index is the door to every doc, so a doc missing from it is a doc nobody opens, and a row pointing at nothing is a
 * dead end. `docs/index.md` does not list itself.
 */
export function indexGaps(dir = ROOT) {
  const index = readFileSync(join(dir, "docs", "index.md"), "utf8")
  const listed = new Set([...index.matchAll(/\|\s*`([^`]+\.md)`/g)].map((match) => match[1]!))
  const present = [
    "README.md",
    "TASKS.md",
    "MISSION.md",
    "CONTRIBUTING.md",
    "CHANGELOG.md",
    "NOTICE.md",
    "PRIVACY.md",
    ...readdirSync(join(dir, "docs"))
      .filter((name) => name.endsWith(".md") && name !== "index.md")
      .map((name) => `docs/${name}`),
  ]
  const problems: string[] = []

  for (const name of present) if (!listed.has(name)) problems.push(`${name} is not in docs/index.md`)
  for (const name of listed) if (!existsSync(join(dir, name))) problems.push(`docs/index.md lists ${name}, which is not there`)

  return problems
}

/** `scripts/README.md` is the map to 27 checks, so a script missing from it is one nobody finds. */
export function scriptGaps(dir = ROOT) {
  const map = readFileSync(join(dir, "scripts", "README.md"), "utf8")
  const listed = new Set([...map.matchAll(/\|\s*`([^`]+\.(?:ts|ps1))`/g)].map((match) => match[1]!))
  const present = readdirSync(join(dir, "scripts"))
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
    .concat(readdirSync(join(dir, "scripts")).filter((name) => name.endsWith(".ps1")))
  const problems: string[] = []

  for (const name of present) if (!listed.has(name)) problems.push(`scripts/${name} is not in scripts/README.md`)
  for (const name of listed) if (!existsSync(join(dir, "scripts", name))) problems.push(`scripts/README.md lists ${name}, which is not there`)

  return problems
}

export function brokenLinks(path: string) {
  const text = readFileSync(path, "utf8")

  return fileLinks(text).filter((link) => !existsSync(join(dirname(path), link)))
}

if (import.meta.main) {
  const problems: string[] = []
  const list = docs()

  for (const path of list) {
    const name = relative(ROOT, path).replace(/\\/g, "/")
    const lines = lineCount(path)

    if (lines > LIMIT) problems.push(`${name} is ${lines} lines, over ${LIMIT}`)

    for (const link of brokenLinks(path)) problems.push(`${name} links to ${link}, which is not there`)
  }

  problems.push(...indexGaps(), ...scriptGaps())

  console.log(`${list.length} doc(s), longest ${Math.max(...list.map(lineCount))} line(s)`)

  if (problems.length > 0) {
    for (const problem of problems) console.error(`- ${problem}`)
    process.exit(1)
  }

  console.log("ok  every doc is short, and every link resolves")
}
