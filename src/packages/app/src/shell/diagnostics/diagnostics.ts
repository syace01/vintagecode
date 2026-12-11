export type DiagnosticsFacts = {
  version?: string
  os?: string
  /** The saved route, which is a proxy URL: it may carry a user name and a password. */
  route?: string
  /** The id the key server knows this machine by. It is shown in the gate too, for support. */
  deviceId?: string
  key?: { hours: number; minutes: number; expired: boolean }
}

/** A support note is short on purpose. A longer one is cut here, not in the dialog. */
export const MAX_DIAGNOSTICS_LINES = 100

/** A route with any user name and password cut off, so a support copy never carries a credential. */
export function redactRoute(route: string | undefined) {
  if (!route) return undefined

  try {
    const url = new URL(route)

    if (!url.username && !url.password) return route

    return `${url.protocol}//${url.host}`
  } catch {
    // Something that is not a URL may still hold a token, so it is not printed at all.
    return "unreadable"
  }
}

function keyLine(key: DiagnosticsFacts["key"]) {
  if (!key) return "key: none"

  if (key.expired) return "key: ended"

  return `key: ${key.hours} h ${String(key.minutes).padStart(2, "0")} m left`
}

/** The last `MAX_DIAGNOSTICS_LINES` lines of a text. Nothing here is expected to reach it. */
export function capLines(text: string, max = MAX_DIAGNOSTICS_LINES) {
  const lines = text.split(/\r?\n/)

  if (lines.length <= max) return text

  return lines.slice(-max).join("\n")
}

/**
 * The support note: which build, on which system, on which route, which device and how much key time
 * is left. No key, no token and no address, so it can be pasted into a public issue.
 */
export function diagnosticsText(facts: DiagnosticsFacts) {
  return capLines(
    [
      `version: ${facts.version ?? "unknown"}`,
      `system: ${facts.os ?? "unknown"}`,
      `route: ${redactRoute(facts.route) ?? "none saved"}`,
      `device: ${facts.deviceId ?? "unknown"}`,
      keyLine(facts.key),
    ].join("\n"),
  )
}
