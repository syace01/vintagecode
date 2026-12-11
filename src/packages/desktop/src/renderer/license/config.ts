// Compile-time license settings for the desktop app.
//
// The public key below must match the key the keystore signs leases with. It is
// the verification half only; the private key never ships in the app.
//
// Replace both values for a production build. The URL has to be the host the worker actually answers
// on, no trailing slash: the worker uses it as the gate's return path, so a host that does not
// resolve there sends a finished visitor to nothing.
//   VITE_VINTAGECODE_LICENSE_URL=https://vintagecode-license.vintagecode.workers.dev \
//   bunx electron-vite build
//
// The URL can also be set at runtime through VINTAGECODE_LICENSE_URL, which makes
// local testing possible without a rebuild.

export const LICENSE_URL: string =
  (typeof process !== "undefined" && process.env?.VINTAGECODE_LICENSE_URL) ||
  import.meta.env.VITE_VINTAGECODE_LICENSE_URL ||
  "https://vintagecode-license.vintagecode.workers.dev"

// SPKI, DER, base64 — exactly what the keystore prints at /health.
export const LICENSE_PUBLIC_KEY: string =
  import.meta.env.VITE_VINTAGECODE_LICENSE_KEY ||
  "MCowBQYDK2VwAyEAIGSVeRQHiZt1v//Bw2RIfZCdyfk9JidZY+sw7P0MgBY="

// The key id inside every lease. It must match the kid the worker signs with.
export const LICENSE_KID = "vc-w7p0mgby"

// A rotation keeps the old key live for one build, so a lease signed before the change still opens the app.
// Both are empty on a normal build; a rotation sets them, ships, then clears them in the next build.
export const LICENSE_PREVIOUS_KEY: string = import.meta.env.VITE_VINTAGECODE_LICENSE_KEY_PREVIOUS || ""
export const LICENSE_PREVIOUS_KID: string = import.meta.env.VITE_VINTAGECODE_LICENSE_KID_PREVIOUS || ""

// Every key this build accepts, the current one first. A lease names its kid, and the verifier picks by that name.
export const LICENSE_KEYS = [
  { kid: LICENSE_KID, key: LICENSE_PUBLIC_KEY },
  ...(LICENSE_PREVIOUS_KEY ? [{ kid: LICENSE_PREVIOUS_KID, key: LICENSE_PREVIOUS_KEY }] : []),
]

// Rotating the pair: `cd keystore && bun run keys` prints a new public key, kid and the four
// `wrangler secret put` commands. Change the two values above in the same commit, then ship a build.
// Leases signed with the old key stop verifying at that point, so never rotate ahead of a build.

// The public site. The gate links to its `#key` section, which explains why one gate buys a key.
// No trailing slash, so `${SITE_URL}/#key` is one slash ahead of the anchor.
export const SITE_URL = "https://vintagecode.pages.dev"

export const GATE_PROVIDER = "workink"

export const STORAGE = {
  device: "vintagecode.license.device",
  lease: "vintagecode.license.lease",
  // When the last gate was started. Only the time, never the key or the token: the key waits on the
  // server, and the app asks for it again after a crash.
  pending: "vintagecode.license.pending",
  // The name this machine is given by the person using it. It never leaves the machine.
  name: "vintagecode.license.device-name",
  // When the lease last verified on this machine. Only the time, never the lease or the key.
  checkedAt: "vintagecode.license.checked-at",
} as const

// The embedded browser is not used; Work.ink opens in the system browser.
export const GATE_START = (uid: string) =>
  `${LICENSE_URL}/v1/gate/${GATE_PROVIDER}/start?uid=${encodeURIComponent(uid)}`

export const CLAIM_URL = (uid: string) => `${LICENSE_URL}/v1/claim?uid=${encodeURIComponent(uid)}`

export const STATUS_URL = (uid: string) =>
  `${LICENSE_URL}/v1/gate/${GATE_PROVIDER}/status?uid=${encodeURIComponent(uid)}`

// Keys are checkpoint-based: 1 gate = 24h, 2 = 36h, 3 = 42h. The poll only
// picks up the key after a gate credit lands; the ladder is shown meanwhile.
export const CLAIM_POLL_MS = 4000
export const CLAIM_TIMEOUT_MS = 15 * 60 * 1000

// A key check that has not answered in 10 seconds has failed for the person at the screen. The card says
// so and offers Retry, instead of a button that looks pressed forever. The poll keeps its own, longer wait.
export const ACTIVATE_TIMEOUT_MS = 10_000
