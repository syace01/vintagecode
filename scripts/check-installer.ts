/**
 * The built installer, checked at the file instead of in a property sheet.
 *
 * A Windows installer carries its own name, its product name and its file version in a resource. Two of those decide how
 * the app looks once installed — the Start menu entry and the data folder — and the third is what a person reads when they
 * ask "which version do I have?". A wrong channel name is invisible until someone buys the wrong thing, and a version that
 * does not match `package.json` is a bug report nobody can place.
 *
 * Run: bun scripts/check-installer.ts            (expects the prod name)
 *      bun scripts/check-installer.ts --dev      (expects the dev name)
 */
import { existsSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"

const ROOT = join(import.meta.dir, "..")
const DESKTOP = join(ROOT, "src", "packages", "desktop")
const DIST = join(DESKTOP, "dist")

export const NAMES = { prod: "VintageCode", dev: "VintageCode Dev", beta: "VintageCode Beta" } as const

export type Installer = { path: string; bytes: number; productName?: string; fileVersion?: string }

/** The installer files in `dist`, largest first: the main one is the biggest by far. */
export function installers(dir = DIST): string[] {
  if (!existsSync(dir)) return []

  return readdirSync(dir)
    .filter((name) => name.endsWith(".exe") && !name.includes("__uninstaller"))
    .map((name) => join(dir, name))
    .sort((a, b) => statSync(b).size - statSync(a).size)
}

export function check(
  installer: Installer,
  expected: { channel: keyof typeof NAMES; version: string; limitMb?: number },
) {
  const problems: string[] = []
  const mb = installer.bytes / 1024 / 1024
  const limit = expected.limitMb ?? 250

  if (installer.productName !== NAMES[expected.channel])
    problems.push(`product name is "${installer.productName ?? "missing"}", expected "${NAMES[expected.channel]}"`)

  if (installer.fileVersion !== expected.version)
    problems.push(`file version is "${installer.fileVersion ?? "missing"}", expected "${expected.version}"`)

  if (mb >= limit) problems.push(`the installer is ${mb.toFixed(1)} MB, at or over the ${limit} MB line`)

  return { problems, mb }
}

/** The four values, read from the file's version resource with PowerShell. */
function versionInfo(path: string) {
  const script = [
    `$v = (Get-Item -LiteralPath '${path.replaceAll("'", "''")}').VersionInfo`,
    '[Console]::Out.WriteLine($v.ProductName + "|" + $v.FileVersion)',
  ].join("; ")

  const run = spawnSync("powershell.exe", ["-NoProfile", "-Command", script], { encoding: "utf8" })

  if (run.status !== 0) return undefined

  const [productName, fileVersion] = run.stdout.trim().split("|")

  return { productName, fileVersion }
}

if (import.meta.main) {
  const channel = process.argv.includes("--dev") ? "dev" : process.argv.includes("--beta") ? "beta" : "prod"
  const pkg = JSON.parse(readFileSync(join(DESKTOP, "package.json"), "utf8")) as { version: string }
  const [path] = installers()

  if (!path) {
    console.error("No installer in dist. Build one first (docs/release.md, \"Building an installer by hand\").")
    process.exit(2)
  }

  const info = versionInfo(path)

  if (!info) {
    console.error(`Could not read the version resource of ${path}`)
    process.exit(2)
  }

  const installer = { path, bytes: statSync(path).size, ...info }
  const result = check(installer, { channel, version: pkg.version })

  console.log(`${path.split(/[\\/]/).pop()}  ${result.mb.toFixed(1)} MB  "${info.productName}"  ${info.fileVersion}`)

  if (result.problems.length > 0) {
    for (const problem of result.problems) console.error(`- ${problem}`)
    process.exit(1)
  }

  console.log(`ok  a ${channel} installer for ${pkg.version}, under 250 MB`)
}
