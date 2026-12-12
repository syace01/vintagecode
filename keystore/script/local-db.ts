// Builds a local test database from schema.sql using wrangler's D1 emulator, then names the tables it
// made. Nothing here touches the live database: `--local` keeps the state under `.wrangler/`. Run with
// `bun run local`.
const cwd = `${import.meta.dir}/..`

function wrangler(args: string[]) {
  const result = Bun.spawnSync([process.execPath, "x", "wrangler", "d1", "execute", "vintagecode-license", "--local", ...args], {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
  })

  if (result.exitCode !== 0) {
    console.error(result.stderr.toString() || result.stdout.toString())
    console.error(`local db: wrangler exited ${result.exitCode}`)

    process.exit(1)
  }

  return result.stdout.toString()
}

wrangler(["--file", "schema.sql", "-y"])

const tables = wrangler(["--command", "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name", "-y"])
// Wrangler adds its own `_cf_METADATA`, and SQLite adds nothing else here; neither is ours to report.
const names = [...tables.matchAll(/"name":\s*"([^"]+)"/g)]
  .map((match) => match[1])
  .filter((name) => name && !name.startsWith("sqlite_") && !name.startsWith("_cf_"))

console.log(`local db: schema applied, ${names.length} tables: ${names.join(", ")}`)

// A schema that applied but made nothing would still exit 0 above, so the count is the real check.
if (names.length === 0) process.exit(1)
