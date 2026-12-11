/**
 * The device id, before it reaches D1.
 *
 * The id the app writes is 128 random bits, so it is not a secret in the usual sense — but a database that holds
 * every machine's id is a database that tells an attacker which machines use this app, and one copied row is
 * enough. A copy of the app's own storage plus the id is a working seat. So the worker stores a keyed hash and
 * never the id itself: the hash answers "have I seen this machine on this key", and nothing else.
 *
 * HMAC-SHA256 with `HWID_SALT`, cut to 16 bytes (32 hex characters). Sixteen bytes is far past the point where
 * two machines collide for any number of devices this shop will sell, and it fits the column the table already
 * has. The row cannot be turned back into the id without the salt, which lives in a Cloudflare secret.
 *
 * The lease still carries the id itself: it is signed, it is returned to the machine that sent it, and the app
 * checks it against its own value. Nothing on the server reads the lease.
 */
export const DEVICE_HASH_PREFIX = "vh-"

// An unset `HWID_SALT` still has to hash: importKey refuses a zero-length key. The default keeps one deploy's rows
// consistent, and setting the secret only makes a leaked database harder to compare against a known id.
const DEFAULT_SALT = "vintagecode"

export async function deviceHash(hwid: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(salt || DEFAULT_SALT),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  )
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(hwid))
  const hex = [...new Uint8Array(signature).subarray(0, 16)].map((byte) => byte.toString(16).padStart(2, "0")).join("")

  return `${DEVICE_HASH_PREFIX}${hex}`
}
