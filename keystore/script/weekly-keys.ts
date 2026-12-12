// Counts new keys per week (UPGRADES.md item 112). The query reads one column, `created_at`: never
// the key and never the owner id, so the answer holds no personal data. It is read only - no INSERT,
// no UPDATE, no schema change - and it runs against the live database by default.
//
//   bun run weekly                 last 12 weeks, live
//   bun run weekly -- --weeks=52   last year, live
//   bun run weekly -- --local      the emulator database under `.wrangler/`
import { countByWeek } from "../src/weekly"

const cwd = `${import.meta.dir}/..`
const local = process.argv.includes("--local")
const weeks = Number(process.argv.find((arg) => arg.startsWith("--weeks="))?.split("=")[1] ?? 12)

const result = Bun.spawnSync(
  [
    process.execPath,
    "x",
    "wrangler",
    "d1",
    "execute",
    "vintagecode-license",
    local ? "--local" : "--remote",
    "--json",
    "--command",
    "SELECT created_at FROM keys ORDER BY created_at",
    "-y",
  ],
  { cwd, stdout: "pipe", stderr: "pipe" },
)

if (result.exitCode !== 0) {
  console.error(result.stderr.toString() || result.stdout.toString())
  console.error(`weekly keys: wrangler exited ${result.exitCode}`)
  process.exit(1)
}

let answer: { results?: { created_at?: number }[] }[]

try {
  const parsed: unknown = JSON.parse(result.stdout.toString())
  if (!Array.isArray(parsed)) throw new Error("not an array")
  answer = parsed as { results?: { created_at?: number }[] }[]
} catch {
  console.error("weekly keys: the database answer was not JSON")
  process.exit(1)
}

const times = answer.flatMap((part) => (part.results ?? []).map((row) => Number(row.created_at)))
const rows = countByWeek(times, Number.isFinite(weeks) ? weeks : 12)

if (rows.length === 0) {
  console.log(`weekly keys: no keys yet (${local ? "local" : "live"})`)
  process.exit(0)
}

const total = rows.reduce((sum, row) => sum + row.keys, 0)

console.log(`week of     new keys   (${local ? "local" : "live"})`)

for (const row of rows) console.log(`${row.week}  ${String(row.keys).padStart(8)}`)

console.log(`total: ${total} key${total === 1 ? "" : "s"} over ${rows.length} week${rows.length === 1 ? "" : "s"}`)
