/**
 * Lists every `keybind:` shortcut written in the app source and reports a combo that two places use.
 * A report only: some combos are deliberately shared, because only one of the two places is on screen.
 * Run: bun scripts/check-keybinds.ts
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

const ROOT = join(import.meta.dir, "..", "src", "packages", "app", "src")

const ORDER = ["ctrl", "alt", "shift", "mod", "cmd", "option"]

/** `shift+mod+d` and `mod+shift+d` are the same chord. */
function normalize(combo: string) {
  const parts = combo
    .toLowerCase()
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => (part === "cmd" || part === "command" ? "mod" : part === "option" ? "alt" : part))

  const key = parts.filter((part) => !ORDER.includes(part)).sort().join("+")
  const modifiers = ORDER.filter((part) => parts.includes(part))

  return [...modifiers, key].join("+")
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)

    if (statSync(path).isDirectory()) return files(path)

    return /\.(ts|tsx)$/.test(name) && !/\.test\.|\.stories\./.test(name) ? [path] : []
  })
}

const uses = new Map<string, Set<string>>()

for (const file of files(ROOT)) {
  const text = readFileSync(file, "utf8")

  for (const match of text.matchAll(/keybind:\s*[`"]([^`"]+)[`"]/g)) {
    for (const combo of match[1].split(",")) {
      const key = normalize(combo)

      if (!key) continue

      const set = uses.get(key) ?? new Set<string>()
      set.add(relative(ROOT, file).replaceAll("\\", "/"))
      uses.set(key, set)
    }
  }
}

const clashes = [...uses.entries()]
  .filter(([, where]) => where.size > 1)
  .sort(([a], [b]) => a.localeCompare(b))

const combos = new Set([...uses.values()].flatMap((where) => [...where]))

console.log(`${uses.size} shortcuts in ${combos.size} files; ${clashes.length} combos used more than once.`)

for (const [combo, where] of clashes) {
  console.log(`  ${combo}`)

  for (const file of [...where].sort()) console.log(`    ${file}`)
}
