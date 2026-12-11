/**
 * The checksum file that goes with every release.
 *
 * A download can be changed between the build machine and the person's disk: a proxy, a mirror, a link that was
 * edited. A published sha256 makes that visible, and it is the only way a downloader can tell that the installer is
 * the one CI built. The format is the one `sha256sum -c` already reads, so no tool has to be written to use it.
 *
 * Write:  bun scripts/release-sums.ts src/packages/desktop/dist --write
 * Check:  bun scripts/release-sums.ts src/packages/desktop/dist --verify SHA256SUMS-Windows.txt
 */
import { createHash } from "node:crypto"
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"

/** What a release carries. A `.blockmap` and the update metadata travel with an installer, so they are summed too. */
export const ASSET = /\.(exe|dmg|zip|AppImage|deb|rpm|blockmap|yml|json)$/i

export function checksum(path: string) {
  return createHash("sha256").update(readFileSync(path)).digest("hex")
}

export function sumLine(path: string) {
  return `${checksum(path)}  ${path.split(/[\\/]/).pop()}`
}

/** Every file in `dir` that a release publishes, sorted by name so two runs give the same file. */
export function sums(dir: string) {
  return readdirSync(dir)
    .filter((name) => ASSET.test(name) && statSync(join(dir, name)).isFile())
    .sort()
    .map((name) => sumLine(join(dir, name)))
    .join("\n")
}

/** A line is `<hex>  <name>`, as `sha256sum` writes it. Anything else is skipped rather than guessed at. */
export function parse(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.match(/^([a-f0-9]{64})\s+\*?(.+)$/i))
    .filter((match): match is RegExpMatchArray => match !== null)
    .map((match) => ({ sum: match[1]!.toLowerCase(), name: match[2]!.trim() }))
}

/** What a check found: `missing` is a file the list names and the folder does not hold, `changed` is a wrong sum. */
export function verify(dir: string, text: string) {
  const missing: string[] = []
  const changed: string[] = []

  for (const entry of parse(text)) {
    const path = join(dir, entry.name)

    try {
      if (!statSync(path).isFile()) throw new Error("not a file")
      if (checksum(path) !== entry.sum) changed.push(entry.name)
    } catch {
      missing.push(entry.name)
    }
  }

  return { missing, changed, checked: parse(text).length }
}

if (import.meta.main) {
  const [dir, flag, file] = process.argv.slice(2)

  if (!dir || (flag !== "--write" && flag !== "--verify")) {
    console.error("Use: bun scripts/release-sums.ts <dir> --write | --verify <sums file>")
    process.exit(2)
  }

  if (flag === "--write") {
    const stamp = process.platform === "win32" ? "Windows" : process.platform === "darwin" ? "macOS" : "Linux"
    const target = join(dir, `SHA256SUMS-${stamp}.txt`)

    writeFileSync(target, sums(dir) + "\n")
    console.log(`Wrote ${target}`)
    process.exit(0)
  }

  if (!file) {
    console.error("--verify needs the sums file")
    process.exit(2)
  }

  const report = verify(dir, readFileSync(file, "utf8"))

  if (report.checked === 0) {
    console.error(`No sum found in ${file}`)
    process.exit(1)
  }

  for (const name of report.missing) console.error(`missing: ${name}`)
  for (const name of report.changed) console.error(`changed: ${name}`)

  if (report.missing.length || report.changed.length) process.exit(1)

  console.log(`${report.checked} file(s) match ${file}`)
}
