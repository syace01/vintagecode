// Compile-time license settings for the desktop app.
//
// The public key below must match the key the keystore signs leases with. It is
// the verification half only; the private key never ships in the app.
//
// Replace both values for a production build:
//   VITE_VINTAGECODE_LICENSE_URL=https://license.vintagecode.dev \
//   bunx electron-vite build
//
// The URL can also be set at runtime through VINTAGECODE_LICENSE_URL, which makes
// local testing possible without a rebuild.

export const LICENSE_URL: string =
  (typeof process !== "undefined" && process.env?.VINTAGECODE_LICENSE_URL) ||
  import.meta.env.VITE_VINTAGECODE_LICENSE_URL ||
  "http://127.0.0.1:8787"

// SPKI, DER, base64 — exactly what the keystore prints at /health.
export const LICENSE_PUBLIC_KEY: string =
  import.meta.env.VITE_VINTAGECODE_LICENSE_KEY ||
  "MCowBQYDK2VwAyEA897/1oZBUgehdsFHjfeCf4a6UMgdRwr2f7IpvW7AGLw="

export const GATE_PROVIDER = "workink"

export const STORAGE = {
  device: "vintagecode.license.device",
  lease: "vintagecode.license.lease",
} as const

// The embedded browser is not used; Work.ink opens in the system browser.
export const GATE_START = (uid: string) =>
  `${LICENSE_URL}/v1/gate/${GATE_PROVIDER}/start?uid=${encodeURIComponent(uid)}`

export const CLAIM_URL = (uid: string) => `${LICENSE_URL}/v1/claim?uid=${encodeURIComponent(uid)}`

// A postback key is 30 days, so the app never needs to phone home mid-session.
// The poll is only used to pick up the key after the gate postback lands.
export const CLAIM_POLL_MS = 4000
export const CLAIM_TIMEOUT_MS = 15 * 60 * 1000
