/**
 * A JSON body this worker accepts. Every route here takes a small object — a key, a device id, a tier — so 4 KB
 * is generous, and anything larger is refused before it is read: a 1 MB body is not a request, it is an attempt
 * to make the worker spend its time on parsing.
 *
 * The length header is checked first. A request without one is read and then measured, which is the only honest
 * way to cap a streamed body.
 */
export const MAX_BODY_BYTES = 4 * 1024

export type JsonBody =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly status: 400 | 413; readonly error: "bad_request" | "too_large" }

export async function readJsonBody(request: Request, limit = MAX_BODY_BYTES): Promise<JsonBody> {
  const declared = request.headers.get("content-length")

  if (declared !== null && Number(declared) > limit) return { ok: false, status: 413, error: "too_large" }
  const text = await request.text().catch(() => undefined)

  if (text === undefined) return { ok: false, status: 400, error: "bad_request" }
  // The bytes of the text, not its characters: one character can be four bytes in UTF-8.
  if (new TextEncoder().encode(text).length > limit) return { ok: false, status: 413, error: "too_large" }

  try {
    return { ok: true, value: JSON.parse(text) as unknown }
  } catch {
    return { ok: false, status: 400, error: "bad_request" }
  }
}
