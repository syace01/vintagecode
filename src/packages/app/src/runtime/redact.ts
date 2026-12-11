/**
 * Text that leaves the app — a log view, a pasted note, a report — must not carry a secret. These rules
 * cover the shapes that actually appear: provider keys, bearer tokens, a license key and a long hex digest.
 * A redacted value keeps its first few characters so a person can tell which key was there.
 */
const SECRET_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  // Provider keys: `sk-proj-…`, `sk-ant-…`, and the plain `sk-…` shape.
  [/\bsk-[A-Za-z0-9_-]{8,}/g, "sk-***"],
  // A bearer token in a header or a log line.
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer ***"],
  // A VintageCode key: three groups of five, upper case.
  [/\bVC-[A-Z0-9]{4,}(?:-[A-Z0-9]{4,})+/g, "VC-***"],
  // A long hex string: a digest, a device id in hex, a session secret.
  [/\b[a-f0-9]{32,}\b/gi, "<hex>"],
]

/**
 * Not a secret, but still the machine's own name: a device id in a log ties every line to one computer. It is
 * hidden in text that leaves the app, and it does not raise the paste warning, because it is not a key.
 */
const DEVICE_RULES: ReadonlyArray<readonly [RegExp, string]> = [[/\bvc-[a-f0-9]{6,}\b/gi, "vc-***"]]

// The device rule goes first: a device id is hex, and the long-hex rule would otherwise hide it as `<hex>` and
// say nothing about what it was.
const RULES: ReadonlyArray<readonly [RegExp, string]> = [...DEVICE_RULES, ...SECRET_RULES]

export function redactSecrets(text: string): string {
  return RULES.reduce((carry, [pattern, replacement]) => carry.replace(pattern, replacement), text)
}

/** True when the text looks like it holds something to redact; used to warn before a paste is sent. */
export function holdsSecret(text: string): boolean {
  // A device id is a long hex string, so it is taken out before the secret rules look: support asks people to
  // paste one, and that must not warn about a key.
  const kept = text.replace(DEVICE_RULES[0]![0], " ")

  return SECRET_RULES.some(([pattern]) => {
    pattern.lastIndex = 0

    return pattern.test(kept)
  })
}
