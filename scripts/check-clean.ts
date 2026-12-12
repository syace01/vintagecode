/**
 * Is the tree clean?
 *
 * A round of work ends with a commit, not with a folder of half-finished files. A stray folder is the usual way an
 * editor's cache, a build output or an agent's own log ends up in a commit months later.
 *
 * Run: bun scripts/check-clean.ts
 */
import { spawnSync } from "node:child_process"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..")

/** The porcelain lines, split, with the two-character status kept. */
export function parse(porcelain: string) {
  return porcelain
    .split("\n")
    .map((line) => line.trimEnd())
    .filter(Boolean)
    .map((line) => ({ status: line.slice(0, 2).trim(), path: line.slice(3) }))
}

if (import.meta.main) {
  const run = spawnSync("git", ["status", "--porcelain"], { cwd: ROOT, encoding: "utf8" })

  if (run.status !== 0) {
    console.error("Not a git checkout, or git is not on the path.")
    process.exit(2)
  }

  const entries = parse(run.stdout)

  if (entries.length === 0) {
    console.log("clean")
    process.exit(0)
  }

  console.log(`${entries.length} uncommitted path(s):`)

  for (const entry of entries) console.log(`  ${entry.status || "?"} ${entry.path}`)

  console.error("\nCommit them with a reason, or ignore them in .gitignore if they are not part of the product.")
  process.exit(1)
}
