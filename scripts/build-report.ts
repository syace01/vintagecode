/**
 * The few lines a release should say about itself.
 *
 * Which version, which commit, which toolchain, how big the download is. A bug report that names a version is only
 * useful when the release page can be tied to a commit, and "it is slow now" is only answerable when the size is written
 * down at the time.
 *
 * Run: bun scripts/build-report.ts                 (print it)
 *      bun scripts/build-report.ts --write FILE    (write it into FILE, for the release notes)
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..")
const DESKTOP = join(ROOT, "src", "packages", "desktop")
const ARTIFACTS = join(DESKTOP, "dist")
const BASELINE = join(ROOT, "bundle-size.json")

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

/**
 * The commit, from the environment when a release sets it, and from git otherwise. A local report used to say
 * "unknown", which is the one line that ties a build to a source.
 */
export function head(dir = ROOT) {
  const set = process.env.VINTAGECODE_COMMIT ?? process.env.GITHUB_SHA

  if (set) return set

  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: dir, encoding: "utf8" }).trim() || undefined
  } catch {
    return undefined
  }
}

/** The installer files a person downloads, with their sizes. */
export function downloads(dir = ARTIFACTS) {
  if (!existsSync(dir)) return []

  return readdirSync(dir)
    .map((name) => ({ name, path: join(dir, name) }))
    .filter((file) => /\.(exe|dmg|AppImage|deb)$/.test(file.name))
    .map((file) => ({ name: file.name, bytes: statSync(file.path).size }))
    .sort((a, b) => b.bytes - a.bytes)
}

export function lines(input: { version?: string; commit?: string; sizes: Array<{ name: string; bytes: number }> }) {
  return [
    "### Build",
    "",
    `- Version: ${input.version ?? "unknown"}`,
    `- Commit: ${input.commit ?? "unknown"}`,
    `- Toolchain: bun ${process.env.BUN_VERSION ?? Bun.version}, node ${process.versions.node}, electron 44`,
    ...input.sizes.map((file) => `- ${file.name}: ${mb(file.bytes)}`),
  ]
}

if (import.meta.main) {
  const pkg = JSON.parse(readFileSync(join(DESKTOP, "package.json"), "utf8")) as { version?: string }
  const baseline = existsSync(BASELINE)
    ? (JSON.parse(readFileSync(BASELINE, "utf8")) as { js?: number; css?: number })
    : undefined

  const text = [
    ...lines({ version: pkg.version, commit: head(), sizes: downloads() }),
    ...(baseline?.js ? [`- Renderer (last measured): ${mb((baseline.js ?? 0) + (baseline.css ?? 0))}`] : []),
    "",
  ].join("\n")

  const at = process.argv.indexOf("--write")
  const file = at >= 0 ? process.argv[at + 1] : undefined

  if (file) {
    writeFileSync(file, text)
    console.log(`wrote ${text.split("\n").length - 1} line(s) to ${file}`)
  } else console.log(text)
}
