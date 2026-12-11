export type DiagnosticsFacts = {
  version?: string
  os?: string
  /** The saved route, which is a proxy URL: it may carry a user name and a password. */
  route?: string
}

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

/**
 * The support note: which build, on which system, on which route. No key, no token, no device name,
 * no address, so it can be pasted into a public issue.
 */
export function diagnosticsText(facts: DiagnosticsFacts) {
  return [
    `version: ${facts.version ?? "unknown"}`,
    `system: ${facts.os ?? "unknown"}`,
    `route: ${redactRoute(facts.route) ?? "none saved"}`,
  ].join("\n")
}
