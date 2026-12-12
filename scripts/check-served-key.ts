// Compares the public key the worker serves at /health with the one the desktop app pins. A rotation
// done on one side only makes every new lease fail to open, and nothing else notices in time.
// Use: bun scripts/check-served-key.ts [url]
const here = import.meta.dir
const config = await Bun.file(`${here}/../src/packages/desktop/src/renderer/license/config.ts`).text()

/** The first quoted string after the name; the value may sit under an env fallback. */
function pinned(name: string) {
  const at = config.indexOf(`export const ${name}`)

  if (at < 0) return undefined

  return config.slice(at).match(/"([^"]+)"/)?.[1]
}

const url = process.argv[2] ?? "https://vintagecode-license.vintagecode.workers.dev"
const key = pinned("LICENSE_PUBLIC_KEY")
const kid = pinned("LICENSE_KID")

if (!key || !kid) {
  console.error("served key: the app's pinned key or kid was not found in config.ts")
  process.exit(1)
}

const response = await fetch(`${url}/health`, { signal: AbortSignal.timeout(20_000) }).catch((error) => {
  console.error(`served key: ${url} did not answer: ${String(error)}`)
  process.exit(1)
})

if (!response.ok) {
  console.error(`served key: ${url}/health answered ${response.status}`)
  process.exit(1)
}

const body = (await response.json().catch(() => undefined)) as
  | { publicKey?: string; kid?: string; version?: string }
  | undefined

if (!body) {
  console.error(`served key: ${url}/health answered ${response.status} without JSON`)
  process.exit(1)
}

// The key decides whether a lease opens, so a mismatch is a failure, not a warning.
if (body.publicKey !== key) {
  console.error("served key: MISMATCH")
  console.error(`  app pins:  ${key}`)
  console.error(`  worker has: ${body.publicKey ?? "(none)"}`)
  process.exit(1)
}

if (body.kid !== kid) {
  console.error("served key: the key matches but the kid does not")
  console.error(`  app pins:  ${kid}`)
  console.error(`  worker has: ${body.kid ?? "(none)"}`)
  process.exit(1)
}

console.log(`served key: the worker and the app agree (kid ${kid}, worker build ${body.version ?? "unknown"})`)
