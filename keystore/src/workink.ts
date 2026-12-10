// Work.ink, two calls:
//   - the Link Override API lets one link return to a per-user callback URL, which is how the
//     device id reaches us after the gate;
//   - the token API proves the gate was really completed, and `deleteToken` makes it single-use.

type Override = { sr?: string }

type Validation = {
  valid?: boolean
  deleted?: boolean
  info?: {
    token?: string
    createdAt?: number
    byIp?: string
    linkId?: number
    expiresAfter?: number
  }
}

export async function overrideDestination(apiBase: string, destination: string) {
  const response = await fetch(`${apiBase}/_api/v2/override?destination=${encodeURIComponent(destination)}`)

  if (!response.ok) throw new Error(`work.ink override failed: ${response.status}`)

  const data = (await response.json()) as Override

  if (!data.sr) throw new Error("work.ink override returned no sr")

  return data.sr
}

export async function consumeToken(apiBase: string, token: string) {
  const response = await fetch(`${apiBase}/_api/v2/token/isValid/${encodeURIComponent(token)}?deleteToken=1`, {
    headers: { "user-agent": "vintagecode-license" },
  })

  if (!response.ok) return undefined

  const data = (await response.json()) as Validation

  if (!data.valid) return undefined

  return data.info
}
