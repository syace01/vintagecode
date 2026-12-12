/**
 * A folder with a space and an accent in its name.
 *
 * "C:\Users\José Pérez\Mes documents\VintageCode" is an ordinary Windows home. A build that assumes it is not will fail
 * only on someone else's machine, after a release. This makes such a folder in the temp directory, runs a child process
 * there with a path through it, and checks that a written file arrives intact.
 *
 * What it proves: the runtime, the quoting and the argument passing. What it does not prove: the whole installer build,
 * which is the manual check in `docs/manual-checks.md`.
 *
 * Run: bun scripts/check-path-safety.ts
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { spawnSync } from "node:child_process"

export const NASTY = "vintagecode test Ößé ünïcode"

if (import.meta.main) {
  const base = mkdtempSync(join(tmpdir(), "vc-path-"))
  const folder = join(base, NASTY, "sub folder")
  mkdirSync(folder, { recursive: true })

  const script = join(folder, "write ünï.ts")
  writeFileSync(script, 'import { writeFileSync } from "node:fs"\nwriteFileSync(process.argv[2]!, "ok")\n')

  const out = join(folder, "out put.txt")
  const run = spawnSync(process.execPath, [script, out], { encoding: "utf8" })

  let ok = run.status === 0

  if (ok) {
    try {
      ok = readFileSync(out, "utf8") === "ok"
    } catch {
      ok = false
    }
  }

  console.log(`folder: ${folder}`)
  console.log(ok ? "ok  a child process read and wrote a path with a space and an accent" : "FAIL")

  if (!ok) console.error(run.stderr || run.error)

  rmSync(base, { recursive: true, force: true })
  process.exit(ok ? 0 : 1)
}
