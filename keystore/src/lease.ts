// Lease signing. The format is the one the desktop app verifies offline: base64url(JSON claims) +
// "." + base64url(Ed25519 signature over the claim bytes). Nothing else is implied, so the app and
// this worker can change versions without a schema negotiation.

export type Claims = {
  v: 1
  kid: string
  hwid: string
  /** The licence key's short id, from `keyid.ts`. A lease minted before this claim existed has none. */
  keyId?: string
  plan: string
  iat: number
  exp: number
  jti: string
}

export function toBase64Url(bytes: Uint8Array) {
  const binary = String.fromCharCode(...bytes)

  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function fromBase64(value: string) {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)

  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)

  return bytes
}

export async function signLease(privateKeyBase64: string, claims: Claims) {
  const key = await crypto.subtle.importKey("pkcs8", fromBase64(privateKeyBase64), { name: "Ed25519" }, false, [
    "sign",
  ])
  const payload = new TextEncoder().encode(JSON.stringify(claims))
  const signature = await crypto.subtle.sign({ name: "Ed25519" }, key, payload)

  return `${toBase64Url(payload)}.${toBase64Url(new Uint8Array(signature))}`
}
