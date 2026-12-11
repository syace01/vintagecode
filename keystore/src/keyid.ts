// A short, stable id for a licence key: the first 16 hex characters of its SHA-256, of the upper-case
// form so the id does not change with the case a person typed. A lease carries it, so a key can be
// named in a revocation list without the list storing a usable key.
export async function keyId(key: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key.trim().toUpperCase()))

  return [...new Uint8Array(bytes).slice(0, 8)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}
