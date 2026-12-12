// Shapes that must never appear in a built worker. A secret belongs in a Cloudflare secret, so a
// literal that matches one of these in the bundle means it was pasted into the source instead.
const RULES: ReadonlyArray<{ name: string; pattern: RegExp }> = [
  { name: "private key", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "provider key", pattern: /\bsk-[A-Za-z0-9_-]{16,}/ },
  { name: "licence key", pattern: /\bVC-[A-Z0-9]{4,}(?:-[A-Z0-9]{4,}){2,}/ },
  { name: "bearer token", pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/ },
]

/** The names of the rules that matched, empty when the text carries no secret shape. */
export function findSecrets(text: string) {
  return RULES.filter((rule) => rule.pattern.test(text)).map((rule) => rule.name)
}
