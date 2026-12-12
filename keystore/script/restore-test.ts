// Proves a `wrangler d1 export` can be restored: writes two rows into the local database, exports it,
// wipes the local state, restores the dump into the clean database, and compares the counts. Run with
// `bun run restore`. The state it wipes is `keystore/.wrangler/`, the local emulator only.
import { rmSync } from "node:fs"

const cwd = `${import.meta.dir}/..`
const state = `${cwd}/.wrangler/state`
const dump = `${cwd}/.wrangler/restore-test.sql`

function wrangler(args: string[]) {
  const result = Bun.spawnSync([process.execPath, "x", "wrangler", ...args], { cwd, stdout: "pipe", stderr: "pipe" })

  if (result.exitCode !== 0) {
    console.error(result.stderr.toString() || result.stdout.toString())
    console.error(`restore test: wrangler exited ${result.exitCode}`)

    process.exit(1)
  }

  return result.stdout.toString()
}

const sql = (command: string) => wrangler(["d1", "execute", "vintagecode-license", "--local", "--command", command, "-y"])
const count = (table: string) => {
  const output = sql(`SELECT COUNT(*) AS n FROM ${table}`)
  const value = output.match(/"n":\s*(\d+)/)?.[1]

  return value === undefined ? -1 : Number(value)
}

// A clean start, then the schema, then rows a restore has to bring back.
rmSync(state, { recursive: true, force: true })
wrangler(["d1", "execute", "vintagecode-license", "--local", "--file", "schema.sql", "-y"])

sql("INSERT INTO keys (key, uid, hours, created_at, expires_at) VALUES ('VC-RESTORE-TEST0-00000-00000', 'vc-run', 24, 1, 2)")
sql("INSERT INTO devices (key, hwid, first_seen) VALUES ('VC-RESTORE-TEST0-00000-00000', 'vc-restore', 1)")

const before = { keys: count("keys"), devices: count("devices") }

wrangler(["d1", "export", "vintagecode-license", "--local", "--output", dump, "-y"])

// The wipe is the point: a restore that needs the old files is not a restore.
rmSync(state, { recursive: true, force: true })

wrangler(["d1", "execute", "vintagecode-license", "--local", "--file", dump, "-y"])

const after = { keys: count("keys"), devices: count("devices") }
const ok = before.keys === 1 && before.devices === 1 && after.keys === before.keys && after.devices === before.devices

console.log(
  `restore test: keys ${before.keys} -> ${after.keys}, devices ${before.devices} -> ${after.devices} (${ok ? "same" : "lost"})`,
)

if (!ok) process.exit(1)
