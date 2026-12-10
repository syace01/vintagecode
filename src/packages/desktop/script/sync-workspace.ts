#!/usr/bin/env bun
// Refresh the hoisted workspace packages the desktop build resolves through
// node_modules/@opencode. On this checkout the linker installed those as real
// directories instead of junctions, so a source edit inside packages/* would
// otherwise not reach electron-vite. Run before `electron-vite build`.
import { $ } from "bun"
import { readdir } from "node:fs/promises"
import path from "node:path"

const root = path.resolve(import.meta.dir, "../../..")
const scope = path.join(root, "node_modules", "@opencode")
const packages = path.join(root, "packages")

const wanted = process.argv.slice(2)

const names = new Set(wanted)

for (const entry of await readdir(packages, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue
  if (names.size && !names.has(entry.name)) continue

  const target = path.join(scope, entry.name)
  const source = path.join(packages, entry.name)

  await $`robocopy ${source} ${target} /E /XD node_modules .git dist out /NFL /NDL /NJH /NJS /NP`.quiet().nothrow()
  console.log(`synced ${entry.name}`)
}
