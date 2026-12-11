export function errorDescriptionKey(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "localServerStartup" in error &&
    error.localServerStartup === true
  ) {
    return "error.page.description.localServerStartup" as const
  }

  // Two provider answers have a cause the person can act on, so they get their own words.
  const status = errorStatus(error)

  // No answer at all is its own cause: the sentence must tell the person to look at the connection.
  if (status === undefined && errorIsNetwork(error)) return "error.page.description.offline" as const
  if (status === 401) return "error.page.description.unauthorized" as const
  if (status === 429) return "error.page.description.rateLimited" as const
  if (status !== undefined) return "error.page.description.status" as const

  return "error.page.description" as const
}

const NETWORK =
  /fetch failed|failed to fetch|network ?error|net::err_|ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN|ETIMEDOUT|ERR_INTERNET_DISCONNECTED|getaddrinfo/i

/** True when the error says the request never reached anything: a dead network, not a refused one. */
export function errorIsNetwork(error: unknown) {
  const seen = new Set<object>()

  const visit = (value: unknown): boolean => {
    if (value instanceof Error && NETWORK.test(value.message)) return true
    if (typeof value === "string") return NETWORK.test(value)
    if (typeof value !== "object" || value === null || seen.has(value)) return false
    seen.add(value)
    const item = value as Record<string, unknown>

    for (const key of ["code", "message", "name"] as const) {
      const text = item[key]

      if (typeof text === "string" && NETWORK.test(text)) return true
    }

    return visit(item.cause) || visit(item.data) || visit(item.error)
  }

  return visit(error)
}

export function errorStatus(error: unknown) {
  const seen = new Set<object>()

  const visit = (value: unknown): number | undefined => {
    if (typeof value !== "object" || value === null || seen.has(value)) return
    seen.add(value)
    const item = value as Record<string, unknown>

    for (const key of ["status", "statusCode"] as const) {
      const status = item[key]

      if (typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599) return status
    }

    return visit(item.cause) ?? visit(item.data)
  }

  return visit(error)
}
