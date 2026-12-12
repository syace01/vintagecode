/**
 * The shapes a secret takes, in one place, so the file scan and the packed-app scan agree and both can be tested
 * without running either scan.
 */
export const ALLOW = "secretscan:allow"

export const PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  // prettier-ignore
  // The lookbehind matters in a bundle: a CSS class run like `erilog-sk-prompt-output` ends in a word boundary too.
  { name: "provider key", pattern: /(?<![A-Za-z0-9_-])sk-[A-Za-z0-9_-]{20,}/ },
  { name: "private key", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "bearer token", pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/ },
  // A key always holds a digit; the field's own placeholder is `VC-XXXXX-XXXXX-XXXXX-XXXXX`.
  { name: "license key", pattern: /\bVC-(?=[A-Z0-9-]*[0-9])[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}\b/ },
  { name: "github token", pattern: /\bgh[pousr]_[A-Za-z0-9]{30,}/ },
  { name: "aws key", pattern: /\bAKIA[0-9A-Z]{16}\b/ },
]
