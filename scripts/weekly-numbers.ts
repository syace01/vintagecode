/**
 * The weekly note asks for six numbers, and one of them needs no dashboard: the downloads on the newest release.
 *
 * Run: bun scripts/weekly-numbers.ts            (the newest release)
 *      bun scripts/weekly-numbers.ts v2.2.8     (a named tag)
 *
 * The other three (keys issued, leases active, seats used) live in D1 and the Work.ink dashboard, which this script does
 * not touch: reading live customer data from a desk script is not something a weekly note needs.
 */
export type Row = { name: string; downloads: number }
export type Release = { tag_name: string; published_at?: string; assets: Array<{ name: string; download_count: number }> }

/** Only the files a person downloads; the feed and the blockmap are not a download in the weekly sense. */
export function downloadsOnly(release: Release): Row[] {
  return release.assets
    .filter((asset) => !asset.name.endsWith(".blockmap") && asset.name !== "latest.yml" && !asset.name.endsWith(".yml"))
    .map((asset) => ({ name: asset.name, downloads: asset.download_count }))
}

export function note(release: Release, now = new Date()) {
  const rows = downloadsOnly(release)
  const total = rows.reduce((sum, row) => sum + row.downloads, 0)
  const day = now.toISOString().slice(0, 10)

  return [
    `Week of ${day}`,
    `Downloads       : ${total}  (${release.tag_name}, the newest release)`,
    ...rows.map((row) => `                  ${row.name}: ${row.downloads}`),
    "Keys issued     : from the Work.ink dashboard",
    "Leases active   : from D1, read only (docs/weekly.md)",
    "Seats used      : from D1, read only (docs/weekly.md)",
    "Cost            : from the Cloudflare and Work.ink pages",
    "One thing fixed : a sentence, with the issue number",
  ]
}

if (import.meta.main) {
  const tag = process.argv[2]
  const url = tag
    ? `https://api.github.com/repos/syace01/vintagecode/releases/tags/${tag}`
    : "https://api.github.com/repos/syace01/vintagecode/releases/latest"

  const response = await fetch(url, { headers: { accept: "application/vnd.github+json" } }).catch((error: unknown) => {
    console.error(`bad ${url}: ${String(error)}`)
    process.exit(1)
  })

  if (!response.ok) {
    console.error(`bad ${url}: status ${response.status}`)
    process.exit(1)
  }

  console.log(note((await response.json()) as Release).join("\n"))
}
