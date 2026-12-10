// Work.ink, two calls:
//   - the Link Override API lets one link return to a per-user callback URL, which is how the
//     device id reaches us after the gate;
//   - the token endpoint proves the gate was really completed, and `deleteToken` makes it single-use.
//
// With an API key the server uses `verify`, which also refuses a token from another account (403).
// Without one it falls back to the public `isValid`, which answers anyone who holds the token.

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

export async function overrideDestination(apiBase: string, destination: string) {
  const response = await fetch(`${apiBase}/_api/v2/override?destination=${encodeURIComponent(destination)}`)

  if (!response.ok) throw new Error(`work.ink override failed: ${response.status}`)

  const data = (await response.json()) as Override

  if (!data.sr) throw new Error("work.ink override returned no sr")

  return data.sr
}

export async function consumeToken(apiBase: string, token: string, apiKey?: string) {
  const endpoint = apiKey ? "verify" : "isValid"
  const response = await fetch(`${apiBase}/_api/v2/token/${endpoint}/${encodeURIComponent(token)}?deleteToken=1`, {
    headers: {
      "user-agent": "vintagecode-license",
      ...(apiKey ? { "x-api-key": apiKey } : {}),
    },
  })

  // 401 and 403 are our configuration, not the user's mistake: the key is wrong or the token
  // belongs to another account. Throwing keeps the callback from blaming the person at the gate.
  if (apiKey && (response.status === 401 || response.status === 403)) {
    throw new Error(`work.ink rejected the API key (${response.status})`)
  }

  if (!response.ok) return undefined

  const data = (await response.json()) as Validation

  if (!data.valid) return undefined

  return data.info
}
