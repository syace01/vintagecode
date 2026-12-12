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

/** The host the release script publishes to, read from its one constant. */
export function publishedFeed() {
  const push = readFileSync(join(ROOT, "src", "script", "push.ts"), "utf8")

  return `${/const PUBLIC_FEED = "([^"]+)"/.exec(push)?.[1]}/`
}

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

/** What an installed copy asks for, read from the `app-update.yml` electron-updater ships beside the app. */
export function readUpdater(file = join(DIST, "win-unpacked", "resources", "app-update.yml")) {
  if (!existsSync(file)) return undefined

  const text = readFileSync(file, "utf8")

  return { url: /^url: *(\S+)/m.exec(text)?.[1], channel: /^channel: *(\S+)/m.exec(text)?.[1] }
}

/**
 * The packaged app must ask the host the release script publishes to, over https, on the `latest` feed. A wrong host is
 * an app that never updates and never says so.
 */
export function checkUpdater(updater: { url?: string; channel?: string } | undefined, expectedUrl: string) {
  if (!updater) return ["the app carries no app-update.yml"]

  const url = updater.url ?? ""

  return [
    !url.startsWith("https://") ? `the update url is not https: ${url || "missing"}` : undefined,
    url !== expectedUrl ? `the update url is ${url || "missing"}, the release script publishes to ${expectedUrl}` : undefined,
    updater.channel && updater.channel !== "latest" ? `the channel is ${updater.channel}, want latest` : undefined,
  ].filter((problem): problem is string => problem !== undefined)
}

/** The engine's own answer against the marker file beside it. A mismatch is an app that reports one version and runs another. */
export function compareEngine(printed: string, marker: string) {
  const problems: string[] = []

  if (marker.length === 0) problems.push("opencode-cli.version is empty")
  if (printed.length === 0) problems.push("the bundled CLI printed no version")
  else if (marker.length > 0 && !printed.includes(marker)) problems.push(`the CLI prints "${printed}", the marker says "${marker}"`)

  return problems
}

/**
 * Run the bundled engine once. Not the app: `VintageCode.exe --version` launches the window and does not answer (measured
 * 2026-12-12: it held the terminal for 120 s), so the smoke run asks the engine, which answers in about a second.
 */
export function engineSmoke(dir = join(DIST, "win-unpacked", "resources")) {
  const bin = join(dir, process.platform === "win32" ? "opencode-cli.exe" : "opencode-cli")
  const file = join(dir, "opencode-cli.version")

  if (!existsSync(bin)) return { printed: "", marker: "", problems: ["the app carries no bundled CLI"] }
  if (!existsSync(file)) return { printed: "", marker: "", problems: ["the app carries no opencode-cli.version"] }

  const run = spawnSync(bin, ["--version"], { encoding: "utf8", timeout: 20_000 })
  const printed = (run.stdout ?? "").trim()
  const marker = readFileSync(file, "utf8").trim()
  const problems = compareEngine(printed, marker)

  if (run.status !== 0) problems.push(`the CLI exited ${run.status ?? "without a status"}`)

  return { printed, marker, problems }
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

  const updater = checkUpdater(readUpdater(), publishedFeed())
  const engine = engineSmoke()

  result.problems.push(...updater, ...engine.problems)

  if (engine.printed) console.log(`engine: ${engine.printed} (marker ${engine.marker})`)

  if (result.problems.length > 0) {
    for (const problem of result.problems) console.error(`- ${problem}`)
    process.exit(1)
  }

  console.log(`ok  a ${channel} installer for ${pkg.version}, under 250 MB, asking ${publishedFeed()}`)
}
