/**
 * A pasted API key goes wrong in two ways: a space or a newline rides along, or only part of it copied.
 * Both are said before the provider answers, because the provider's own error names the key, not the paste.
 */
export type KeyProblem = "empty" | "whitespace" | "short"

/** A key under this length is worth a second look; local providers may still accept it. */
export const SHORT_KEY = 16

export function keyProblem(value: string): KeyProblem | undefined {
  const text = value.trim()

  if (!text) return "empty"
  if (/\s/.test(text)) return "whitespace"
  if (text.length < SHORT_KEY) return "short"
}

/** A problem that must stop the key from being sent. A short key only warns: the provider decides. */
export function keyBlocking(problem: KeyProblem | undefined) {
  return problem === "empty" || problem === "whitespace"
}
