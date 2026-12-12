// Work.ink, two calls:
//   - the Link Override API lets one link return to a per-user callback URL, which is how the
//     device id reaches us after the gate;
//   - the token endpoint proves the gate was really completed, and `deleteToken` makes it single-use.
//
// With an API key the server uses `verify`, which also refuses a token from another account (403).
// Without one it falls back to the public `isValid`, which answers anyone who holds the token.
//
// The key is the optional half, so a rejected key must not take the gate down. `verify` answering
// 401 means the key expired or was rotated in the dashboard, and a customer standing at the gate
// should still walk away with a key. A rejected key now falls through to `isValid` and the result is
// reported as degraded, so the log names the real problem while the gate keeps minting.

type Override = { sr?: string }

type Validation = {
  valid?: boolean
  deleted?: boolean
  info?: {
    token?: string
    createdAt?: number
    byIp?: string
    linkId?: number
    userId?: number
    expiresAfter?: number
  }
}

export type TokenInfo = NonNullable<Validation["info"]>

export type GateResult =
  | { ok: true; info: TokenInfo; degraded: boolean }
  | { ok: false; reason: "token" | "unavailable" }

/**
 * Whether the token came from another link.
 *
 * `isValid` answers a bare boolean with no link id, so nothing is claimed when Work.ink did not name one: refusing
 * every token because the public fallback cannot identify the link would turn a stale key into a dead gate.
 */
export function foreignLink(linkId: unknown, expected: string | undefined) {
  if (!expected || linkId === undefined || linkId === null) return false

  return String(linkId) !== expected
}

export async function overrideDestination(apiBase: string, destination: string) {
  const response = await fetch(`${apiBase}/_api/v2/override?destination=${encodeURIComponent(destination)}`)

  if (!response.ok) throw new Error(`work.ink override failed: ${response.status}`)

  const data = (await response.json()) as Override

  if (!data.sr) throw new Error("work.ink override returned no sr")

  return data.sr
}

async function ask(apiBase: string, endpoint: "verify" | "isValid", token: string, apiKey?: string) {
  const response = await fetch(`${apiBase}/_api/v2/token/${endpoint}/${encodeURIComponent(token)}?deleteToken=1`, {
    headers: {
      "user-agent": "vintagecode-license",
      ...(apiKey ? { "x-api-key": apiKey } : {}),
    },
  })

  // The body is only read on a 200: an error page from a proxy is not JSON, and parsing it would
  // turn a network problem into an exception that reads like a bad token.
  const body = response.status === 200 ? ((await response.json()) as Validation) : undefined

  return { status: response.status, body }
}

export async function consumeToken(apiBase: string, token: string, apiKey?: string): Promise<GateResult> {
  let degraded = false

  if (apiKey) {
    const strict = await ask(apiBase, "verify", token, apiKey)

    if (strict.status === 200) {
      if (!strict.body?.valid) return { ok: false, reason: "token" }

      return { ok: true, info: strict.body.info ?? {}, degraded }
    }

    // 401 and 403 are our configuration, not the visitor's mistake: the key is wrong or the token
    // belongs to another account. Anything 5xx is Work.ink having a bad day, and the caller should
    // answer 503 rather than blame the person at the gate.
    const rejected = strict.status === 401 || strict.status === 403

    if (!rejected) return strict.status >= 500 ? { ok: false, reason: "unavailable" } : { ok: false, reason: "token" }

    console.warn("work.ink rejected the server API key; falling back to the public token check", {
      status: strict.status,
    })

    degraded = true
  }

  const loose = await ask(apiBase, "isValid", token)

  if (loose.status >= 500) return { ok: false, reason: "unavailable" }
  if (loose.status !== 200) return { ok: false, reason: "token" }

  if (!loose.body?.valid) return { ok: false, reason: "token" }

  return { ok: true, info: loose.body.info ?? {}, degraded }
}
