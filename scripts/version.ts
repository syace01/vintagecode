/**
 * The version number, in every place it is written.
 *
 * Every workspace manifest carries it, and a release is only honest when they agree: the installer names itself from
 * the desktop package, the engine reports its own, and the feed is compared with both. `packages/desktop` is the
 * source of truth; this copies its version to the others, which is what `src/script/sync-workspace.ts` calls during a
 * release.
 *
 * `src/bun.lock` carries the workspace versions too, and `bun install` rewrites them. After a `--set` or `--bump`, run
 * `cd src && bun install --frozen-lockfile` (or plain `bun install`) so the lockfile matches, then commit both — a
 * stale lockfile fails the next frozen install.
 *
 * Run: bun scripts/version.ts                     (print each place; exit 1 when they differ)
 *      bun scripts/version.ts --set 2.4.0         (write that version everywhere)
 *      bun scripts/version.ts --bump patch        (patch, minor or major, from the desktop version)
 *      bun scripts/version.ts --from-desktop      (copy the desktop version to the rest)
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"

const ROOT = join(import.meta.dir, "..")
const SRC = join(ROOT, "src")

/** Where the release is decided. The installer, the feed and the update check all read this one. */
export const TRUTH = "src/packages/desktop/package.json"

const SKIP = new Set(["node_modules", "dist", "out", ".wrangler", ".git", "coverage", ".build"])

const SEMVER = /^\d+\.\d+\.\d+$/

export function readVersion(text: string) {
  return text.match(/^\s*"version":\s*"([^"]+)"/m)?.[1]
}

/** Only the version line changes: a rewrite of the whole file would reflow formatting someone chose. */
export function rewrite(text: string, version: string) {
  return text.replace(/^(\s*"version":\s*")[^"]+(")/m, `$1${version}$2`)
}

/** Every manifest in the workspace that carries a version a person or a service reads. */
export function manifests(dir = SRC): string[] {
  return readdirSync(dir)
    .flatMap((name) => {
      const path = join(dir, name)

      if (statSync(path).isDirectory()) return SKIP.has(name) ? [] : manifests(path)

      return name === "package.json" ? [path] : []
    })
    .filter((path) => readVersion(readFileSync(path, "utf8")) !== undefined)
    .sort()
}

export function versions() {
  return manifests().map((path) => ({
    file: relative(ROOT, path).replace(/\\/g, "/"),
    version: readVersion(readFileSync(path, "utf8")),
  }))
}

export function agree(list: Array<{ file: string; version?: string }>) {
  const found = new Set(list.map((item) => item.version))

  return { same: found.size === 1 && !found.has(undefined), version: [...found][0] }
}

export function next(current: string, kind: "patch" | "minor" | "major") {
  const [major, minor, patch] = current.split(".").map(Number) as [number, number, number]

  if (kind === "major") return `${major + 1}.0.0`
  if (kind === "minor") return `${major}.${minor + 1}.0`

  return `${major}.${minor}.${patch + 1}`
}

export function set(version: string) {
  if (!SEMVER.test(version)) throw new Error(`"${version}" is not a plain x.y.z version`)

  return manifests().map((path) => {
    const before = readFileSync(path, "utf8")
    const after = rewrite(before, version)

    if (after !== before) writeFileSync(path, after)

    return { file: relative(ROOT, path).replace(/\\/g, "/"), changed: after !== before }
  })
}

if (import.meta.main) {
  const argv = process.argv.slice(2)
  const list = versions()
  const state = agree(list)
  const truth = list.find((item) => item.file === TRUTH)?.version ?? "0.0.0"

  const at = argv.indexOf("--set")
  const bumpAt = argv.indexOf("--bump")

  const write = (version: string) => {
    const written = set(version)
    const changed = written.filter((item) => item.changed)

    for (const item of changed) console.log(`wrote ${item.file} ${version}`)
    console.log(`${changed.length} of ${written.length} manifest(s) changed to ${version}`)
    process.exit(0)
  }

  if (at >= 0) write(argv[at + 1] ?? "")
  if (bumpAt >= 0) write(next(truth, (argv[bumpAt + 1] ?? "patch") as "patch" | "minor" | "major"))
  if (argv.includes("--from-desktop")) write(truth)

  for (const item of list) console.log(`${item.file.padEnd(44)} ${item.version ?? "missing"}`)

  if (!state.same) {
    console.error(`\n${list.length} manifest(s) disagree. Align them: bun scripts/version.ts --from-desktop`)
    process.exit(1)
  }

  console.log(`\nEvery manifest says ${state.version}.`)
}
