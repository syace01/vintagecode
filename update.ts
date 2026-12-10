// VintageCode engine updater.
//
// The desktop app updates itself through app-update.yml; this script is for the portable
// `build/` layout, where the engine binary sits in build/resources. It pulls the branded CLI
// asset from this repository's latest GitHub release, verifies it runs, and swaps it in.
//
// Usage:
//   bun update.ts           update now if a newer release exists
//   bun update.ts --check   report only, change nothing
//   bun update.ts --if-due  update only when the last check is older than DUE_HOURS
//   bun update.ts --quiet   no console output unless something changed

import { $ } from "bun"
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const REPO = "vintagecode-group/vintagecode"
const ASSET_CLI = "vintagecode-cli-win-x64.exe"
const ASSET_VERSION = "vintagecode-cli.version"
const DUE_HOURS = 6

const root = import.meta.dir
const build = join(root, "build")
const resources = join(build, "resources")
const engine = join(resources, "opencode-cli.exe")
const versionFile = join(resources, "opencode-cli.version")
const stamp = join(root, "backup", ".last-update-check")
const backup = join(root, "backup")
const staging = join(root, "backup", "staging")

const check = process.argv.includes("--check")
const ifDue = process.argv.includes("--if-due")
const quiet = process.argv.includes("--quiet")

function log(message: string) {
  if (!quiet) console.log(message)
}

function read(file: string) {
  try {
    return readFileSync(file, "utf8").trim()
  } catch {
    return ""
  }
}

function parseVersion(value: string) {
  const match = value.match(/(\d+)\.(\d+)\.(\d+)/)
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : undefined
}

function newer(a: string, b: string) {
  const left = parseVersion(a)
  const right = parseVersion(b)
  if (!left || !right) return a !== b
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return left[i] > right[i]
  }
  return false
}

function dueNow() {
  try {
    return (Date.now() - statSync(stamp).mtimeMs) / 36e5 >= DUE_HOURS
  } catch {
    return true
  }
}

function markChecked() {
  mkdirSync(backup, { recursive: true })
  writeFileSync(stamp, new Date().toISOString())
}

function pruneBackups() {
  const kept = readdirSync(backup)
    .filter((name) => name.startsWith("opencode-cli-") && name.endsWith(".exe"))
    .map((name) => ({ name, at: statSync(join(backup, name)).mtimeMs }))
    .sort((a, b) => b.at - a.at)

  for (const entry of kept.slice(3)) rmSync(join(backup, entry.name), { force: true })
}

async function release() {
  const response = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "vintagecode-update" },
  })

  if (!response.ok) throw new Error(`release lookup failed: ${response.status}`)

  const data = (await response.json()) as {
    tag_name?: string
    assets?: Array<{ name: string; browser_download_url: string; size: number }>
  }

  const tag = (data.tag_name ?? "").replace(/^v/, "")
  const cli = data.assets?.find((asset) => asset.name === ASSET_CLI)
  const marker = data.assets?.find((asset) => asset.name === ASSET_VERSION)

  if (!cli) throw new Error(`release ${tag || "(untagged)"} has no ${ASSET_CLI} asset`)

  return { version: tag, cli, marker }
}

log("VintageCode engine updater")
log(`repo: ${REPO}`)

if (ifDue && !dueNow()) {
  log(`last check was under ${DUE_HOURS}h ago; skipping`)
  process.exit(0)
}

const installed = read(versionFile)
log(`installed: ${installed || "unknown"}`)

let latest: Awaited<ReturnType<typeof release>>

try {
  latest = await release()
} catch (error) {
  log(`check failed: ${(error as Error).message}`)
  process.exit(check ? 1 : 0)
}

log(`latest: ${latest.version || "unknown"}`)

if (check) {
  markChecked()
  const exists = Boolean(installed) && latest.version ? newer(latest.version, installed) : true
  log(exists ? "update available" : "already current")
  process.exit(0)
}

if (installed && latest.version && !newer(latest.version, installed)) {
  markChecked()
  log("already current")
  process.exit(0)
}

rmSync(staging, { recursive: true, force: true })
mkdirSync(staging, { recursive: true })

const downloaded = join(staging, ASSET_CLI)
log(`downloading ${latest.cli.size ? Math.round((latest.cli.size / 1024 / 1024) * 10) / 10 + " MB" : ""}`)

const response = await fetch(latest.cli.browser_download_url, {
  headers: { "user-agent": "vintagecode-update" },
})

if (!response.ok) {
  log(`download failed: ${response.status}`)
  process.exit(1)
}

await Bun.write(downloaded, response)

const reported = (await $`"${downloaded}" --version`.text().catch(() => "")).trim()
const expected = latest.marker ? (await fetch(latest.marker.browser_download_url)).text().then((v) => v.trim()) : latest.version

if (expected && !reported.includes(expected)) {
  log(`downloaded engine reports "${reported}", expected ${expected}`)
  process.exit(1)
}

if (installed) {
  mkdirSync(backup, { recursive: true })
  copyFileSync(engine, join(backup, `opencode-cli-${installed}.exe`))
  pruneBackups()
}

copyFileSync(downloaded, engine)
writeFileSync(versionFile, expected || latest.version)
rmSync(staging, { recursive: true, force: true })
markChecked()

log(`engine updated to ${expected || latest.version}. Relaunch VintageCode to use it.`)
