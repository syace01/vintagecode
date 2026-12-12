/**
 * The versions this build is supposed to use, checked against the ones installed.
 *
 * A build is only worth measuring when the tools are the same: a bun two minors away can lay out `node_modules`
 * differently, and an Electron that drifted from the declared version changes what the renderer ships. Both are read
 * from files, so the answer does not depend on what a shell happens to have on `PATH`.
 *
 * Run: bun scripts/check-toolchain.ts
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..")

export type Report = { checked: Array<{ name: string; want: string; have: string; ok: boolean }> }

function read(path: string) {
  try {
    return readFileSync(path, "utf8").trim()
  } catch {
    return undefined
  }
}

function major(version: string) {
  return Number(version.replace(/^v/, "").split(".")[0])
}

/** The version this repository was built and tested with. */
export function pinnedBun() {
  return read(join(ROOT, ".bun-version"))
}

/** The Electron version the desktop package declares, and the one that is installed for it. */
export function electronVersions() {
  const declared = read(join(ROOT, "src/packages/desktop/package.json"))
  const installed = read(join(ROOT, "src/packages/desktop/node_modules/electron/package.json"))

  const want = declared?.match(/"electron":\s*"([^"]+)"/)?.[1]
  const have = installed?.match(/"version":\s*"([^"]+)"/)?.[1]

  return { want, have }
}

export function report(installed: { bun: string; node: string }): Report {
  const want = pinnedBun()
  const electron = electronVersions()
  const checked: Report["checked"] = []

  if (want) checked.push({ name: "bun", want, have: installed.bun, ok: installed.bun === want })
  checked.push({ name: "node", want: ">=22", have: installed.node, ok: major(installed.node) >= 22 })

  if (electron.want)
    checked.push({ name: "electron", want: electron.want, have: electron.have ?? "not installed", ok: electron.want === electron.have })

  return { checked }
}

if (import.meta.main) {
  const result = report({ bun: Bun.version, node: process.version })
  const bad = result.checked.filter((item) => !item.ok)

  for (const item of result.checked) {
    console.log(`${item.ok ? "ok " : "bad"} ${item.name.padEnd(8)} want ${item.want.padEnd(10)} have ${item.have}`)
  }

  if (bad.length) {
    console.error(`\n${bad.length} tool(s) do not match. Install the pinned bun: https://bun.sh`)
    process.exit(1)
  }
}
