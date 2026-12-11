// Offline lease verification in the renderer.
//
// The keystore signs a small canonical JSON document with Ed25519. This module
// verifies that signature with a self-contained RFC 8032 implementation:
// BigInt field arithmetic plus SHA-512 from WebCrypto (which every Chromium
// build has). It exists instead of crypto.subtle Ed25519 because Electron
// renderers do not consistently expose Ed25519, and a build that cannot verify
// its own lease is a build that never opens.

export type Claims = {
  v: 1
  kid: string
  hwid: string
  /** The licence key's short id. Optional: a lease minted before this claim existed has none. */
  keyId?: string
  plan: string
  iat: number
  exp: number
  jti: string
}

/** A key this build accepts, with the id the worker signs into every lease under it. */
export type AcceptedKey = { key: string; kid?: string }

export type VerifyResult =
  | { ok: true; claims: Claims; expiresAt: Date }
  | {
      ok: false
      reason: "malformed" | "signature" | "expired" | "device" | "unsupported" | "lifetime" | "clock" | "key"
    }

// A real lease is one gate's worth of hours (24, 36 or 42) capped by the key's own expiry, so this
// ceiling never trips a lease the shop issued. It exists for the case a signing key leaves the shop:
// without it a lease stamped a year out verifies clean and the app stays unlocked. Two days leaves room
// for a 42-hour gate plus a late renewal, and nothing longer is ever minted on purpose.
const MAX_LEASE_SECONDS = 48 * 60 * 60

// A clock this far ahead of the signer means a stamped-in-the-future lease, not a slow device.
const MAX_CLOCK_SKEW_SECONDS = 300

const P = 2n ** 255n - 19n
const L = 2n ** 252n + 27742317777372353535851937790883648493n
const D = 37095705934669439343138083508754565189542113879843219016388785533085940283555n

const ZERO = 0n
const ONE = 1n

type Point = { x: bigint; y: bigint; z: bigint; t: bigint }

const IDENTITY: Point = { x: ZERO, y: ONE, z: ONE, t: ZERO }

function mod(value: bigint) {
  const result = value % P
  return result >= ZERO ? result : result + P
}

function pow(base: bigint, exponent: bigint) {
  let result = ONE
  let factor = mod(base)
  let power = exponent

  while (power > ZERO) {
    if (power & ONE) result = mod(result * factor)
    factor = mod(factor * factor)
    power >>= ONE
  }

  return result
}

function invert(value: bigint) {
  return pow(value, P - 2n)
}

function add(a: Point, b: Point): Point {
  const a1 = mod((a.y - a.x) * (b.y - b.x))
  const b1 = mod((a.y + a.x) * (b.y + b.x))
  const c1 = mod(2n * D * a.t * b.t)
  const d1 = mod(2n * a.z * b.z)
  const e1 = b1 - a1
  const f1 = d1 - c1
  const g1 = d1 + c1
  const h1 = b1 + a1

  return {
    x: mod(e1 * f1),
    y: mod(g1 * h1),
    z: mod(f1 * g1),
    t: mod(e1 * h1),
  }
}

function double(a: Point): Point {
  const a1 = mod(a.x * a.x)
  const b1 = mod(a.y * a.y)
  const c1 = mod(2n * a.z * a.z)
  const d1 = mod(-a1)
  const e1 = mod((a.x + a.y) * (a.x + a.y) - a1 - b1)
  const g1 = d1 + b1
  const f1 = g1 - c1
  const h1 = d1 - b1

  return {
    x: mod(e1 * f1),
    y: mod(g1 * h1),
    z: mod(f1 * g1),
    t: mod(e1 * h1),
  }
}

function multiply(point: Point, scalar: bigint) {
  let result = IDENTITY
  let addend = point
  let k = scalar

  while (k > ZERO) {
    if (k & ONE) result = add(result, addend)
    addend = double(addend)
    k >>= ONE
  }

  return result
}

function encode(point: Point) {
  const z = invert(point.z)
  const x = mod(point.x * z)
  const y = mod(point.y * z)
  const bytes = new Uint8Array(32)

  let value = y
  for (let i = 0; i < 32; i++) {
    bytes[i] = Number(value & 0xffn)
    value >>= 8n
  }

  bytes[31] = (bytes[31]! & 0x7f) | (Number(x & ONE) << 7)
  return bytes
}

const BASE: Point = {
  x: 15112221349535400772501151409588531511454012693041857206046113283949847762202n,
  y: 46316835694926478169428394003475163141307993866256225615783033603165251855960n,
  z: ONE,
  t: mod(
    15112221349535400772501151409588531511454012693041857206046113283949847762202n *
      46316835694926478169428394003475163141307993866256225615783033603165251855960n,
  ),
}

function decode(bytes: Uint8Array): Point | undefined {
  if (bytes.length !== 32) return undefined

  const copy = Uint8Array.from(bytes)
  const sign = (copy[31]! >> 7) & 1
  copy[31] = copy[31]! & 0x7f

  let y = ZERO
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(copy[i]!)

  if (y >= P) return undefined

  const y2 = mod(y * y)
  const u = mod(y2 - ONE)
  const v = mod(D * y2 + ONE)
  const v3 = mod(v * v * v)
  const v7 = mod(v3 * v3 * v)

  let x = mod(u * v3 * pow(u * v7, (P - 5n) / 8n))

  if (mod(v * x * x) !== u) {
    x = mod(x * pow(2n, (P - 1n) / 4n))
  }

  if (mod(v * x * x) !== u) return undefined

  const odd = Number(x & ONE)
  if (odd !== sign) x = mod(-x)

  return { x, y, z: ONE, t: mod(x * y) }
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function base64urlToBytes(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/")
  return base64ToBytes(padded + "=".repeat((4 - (padded.length % 4)) % 4))
}

function littleEndianToScalar(bytes: Uint8Array) {
  let value = ZERO
  for (let i = bytes.length - 1; i >= 0; i--) value = (value << 8n) | BigInt(bytes[i]!)
  return value
}

// SHA-512 (FIPS 180-4) in plain BigInt. It runs here instead of through
// crypto.subtle because subtle is absent on a non-secure renderer origin, and a
// lease check must not depend on how Electron served the page.
const MASK = (ONE << 64n) - ONE

const K = [
  0x428a2f98d728ae22n, 0x7137449123ef65cdn, 0xb5c0fbcfec4d3b2fn, 0xe9b5dba58189dbbcn,
  0x3956c25bf348b538n, 0x59f111f1b605d019n, 0x923f82a4af194f9bn, 0xab1c5ed5da6d8118n,
  0xd807aa98a3030242n, 0x12835b0145706fben, 0x243185be4ee4b28cn, 0x550c7dc3d5ffb4e2n,
  0x72be5d74f27b896fn, 0x80deb1fe3b1696b1n, 0x9bdc06a725c71235n, 0xc19bf174cf692694n,
  0xe49b69c19ef14ad2n, 0xefbe4786384f25e3n, 0x0fc19dc68b8cd5b5n, 0x240ca1cc77ac9c65n,
  0x2de92c6f592b0275n, 0x4a7484aa6ea6e483n, 0x5cb0a9dcbd41fbd4n, 0x76f988da831153b5n,
  0x983e5152ee66dfabn, 0xa831c66d2db43210n, 0xb00327c898fb213fn, 0xbf597fc7beef0ee4n,
  0xc6e00bf33da88fc2n, 0xd5a79147930aa725n, 0x06ca6351e003826fn, 0x142929670a0e6e70n,
  0x27b70a8546d22ffcn, 0x2e1b21385c26c926n, 0x4d2c6dfc5ac42aedn, 0x53380d139d95b3dfn,
  0x650a73548baf63den, 0x766a0abb3c77b2a8n, 0x81c2c92e47edaee6n, 0x92722c851482353bn,
  0xa2bfe8a14cf10364n, 0xa81a664bbc423001n, 0xc24b8b70d0f89791n, 0xc76c51a30654be30n,
  0xd192e819d6ef5218n, 0xd69906245565a910n, 0xf40e35855771202an, 0x106aa07032bbd1b8n,
  0x19a4c116b8d2d0c8n, 0x1e376c085141ab53n, 0x2748774cdf8eeb99n, 0x34b0bcb5e19b48a8n,
  0x391c0cb3c5c95a63n, 0x4ed8aa4ae3418acbn, 0x5b9cca4f7763e373n, 0x682e6ff3d6b2b8a3n,
  0x748f82ee5defb2fcn, 0x78a5636f43172f60n, 0x84c87814a1f0ab72n, 0x8cc702081a6439ecn,
  0x90befffa23631e28n, 0xa4506cebde82bde9n, 0xbef9a3f7b2c67915n, 0xc67178f2e372532bn,
  0xca273eceea26619cn, 0xd186b8c721c0c207n, 0xeada7dd6cde0eb1en, 0xf57d4f7fee6ed178n,
  0x06f067aa72176fban, 0x0a637dc5a2c898a6n, 0x113f9804bef90daen, 0x1b710b35131c471bn,
  0x28db77f523047d84n, 0x32caab7b40c72493n, 0x3c9ebe0a15c9bebcn, 0x431d67c49c100d4cn,
  0x4cc5d4becb3e42b6n, 0x597f299cfc657e2an, 0x5fcb6fab3ad6faecn, 0x6c44198c4a475817n,
]

const INITIAL = [
  0x6a09e667f3bcc908n, 0xbb67ae8584caa73bn, 0x3c6ef372fe94f82bn, 0xa54ff53a5f1d36f1n,
  0x510e527fade682d1n, 0x9b05688c2b3e6c1fn, 0x1f83d9abfb41bd6bn, 0x5be0cd19137e2179n,
]

const rotate = (value: bigint, count: bigint) => ((value >> count) | (value << (64n - count))) & MASK

function sha512(bytes: Uint8Array): Uint8Array {
  const length = bytes.length
  const padded = new Uint8Array((((length + 16) >> 7) + 1) << 7)
  padded.set(bytes)
  padded[length] = 0x80

  const view = new DataView(padded.buffer)
  view.setBigUint64(padded.length - 8, BigInt(length) * 8n)

  const state = INITIAL.slice()
  const words = new Array<bigint>(80)

  for (let offset = 0; offset < padded.length; offset += 128) {
    for (let index = 0; index < 16; index++) words[index] = view.getBigUint64(offset + index * 8)

    for (let index = 16; index < 80; index++) {
      const low = words[index - 15]!
      const high = words[index - 2]!
      const s0 = rotate(low, 1n) ^ rotate(low, 8n) ^ (low >> 7n)
      const s1 = rotate(high, 19n) ^ rotate(high, 61n) ^ (high >> 6n)
      words[index] = (words[index - 16]! + s0 + words[index - 7]! + s1) & MASK
    }

    let [a, b, c, d, e, f, g, h] = state as [bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint]

    for (let index = 0; index < 80; index++) {
      const s1 = rotate(e, 14n) ^ rotate(e, 18n) ^ rotate(e, 41n)
      const choice = (e & f) ^ (~e & g)
      const temp1 = (h + s1 + choice + K[index]! + words[index]!) & MASK
      const s0 = rotate(a, 28n) ^ rotate(a, 34n) ^ rotate(a, 39n)
      const majority = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (s0 + majority) & MASK

      h = g
      g = f
      f = e
      e = (d + temp1) & MASK
      d = c
      c = b
      b = a
      a = (temp1 + temp2) & MASK
    }

    state[0] = (state[0]! + a) & MASK
    state[1] = (state[1]! + b) & MASK
    state[2] = (state[2]! + c) & MASK
    state[3] = (state[3]! + d) & MASK
    state[4] = (state[4]! + e) & MASK
    state[5] = (state[5]! + f) & MASK
    state[6] = (state[6]! + g) & MASK
    state[7] = (state[7]! + h) & MASK
  }

  const out = new Uint8Array(64)
  const outView = new DataView(out.buffer)
  for (let index = 0; index < 8; index++) outView.setBigUint64(index * 8, state[index]!)
  return out
}

function concat(...parts: Uint8Array[]) {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const result = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    result.set(part, offset)
    offset += part.length
  }
  return result
}

function validSignature(publicKey: Uint8Array, message: Uint8Array, signature: Uint8Array) {
  if (signature.length !== 64) return false

  const a = decode(publicKey)
  const r = decode(signature.subarray(0, 32))
  if (!a || !r) return false

  const s = littleEndianToScalar(signature.subarray(32))
  if (s >= L) return false

  const k = littleEndianToScalar(sha512(concat(signature.subarray(0, 32), publicKey, message))) % L
  const expected = encode(add(r, multiply(a, k)))
  const actual = encode(multiply(BASE, s))

  // Constant time on purpose: every byte is compared and the answer is taken once, so the time a refused
  // signature takes says nothing about where the first difference was.
  let difference = 0
  for (let i = 0; i < 32; i++) difference |= expected[i]! ^ actual[i]!

  return difference === 0
}

export async function verifyLease(
  lease: string,
  publicKeyB64: string,
  options: { hwid?: string; now?: number; keys?: AcceptedKey[] } = {},
): Promise<VerifyResult> {
  if (typeof lease !== "string") return { ok: false, reason: "malformed" }

  const parts = lease.split(".")
  if (parts.length !== 2) return { ok: false, reason: "malformed" }

  let payload: Uint8Array
  let signature: Uint8Array
  let claims: Claims

  try {
    payload = base64urlToBytes(parts[0]!)
    signature = base64urlToBytes(parts[1]!)
    claims = JSON.parse(new TextDecoder().decode(payload)) as Claims
  } catch {
    return { ok: false, reason: "malformed" }
  }

  // An empty kid still verifies, but it names no key: support cannot tell two builds apart. Refuse it.
  if (claims?.v !== 1 || typeof claims.exp !== "number" || typeof claims.kid !== "string" || claims.kid.length === 0) {
    return { ok: false, reason: "malformed" }
  }

  // The key id is optional, because a lease minted before it existed has none. When it is there it
  // has to be text: a number here is a hand edit, and a hand edit is not a lease.
  if (claims.keyId !== undefined && typeof claims.keyId !== "string") return { ok: false, reason: "malformed" }

  // Rotation keeps two keys live: a lease that names the old kid still verifies while it lasts. The name has to
  // be one this build knows, or a lease signed by a retired key would be taken as long as its hours allowed.
  const accepted = options.keys?.length ? options.keys : [{ key: publicKeyB64 }]
  const named = accepted.filter((item) => item.kid !== undefined)

  if (named.length > 0 && !named.some((item) => item.kid === claims.kid)) return { ok: false, reason: "key" }

  const candidates = named.length > 0 ? named.filter((item) => item.kid === claims.kid) : accepted

  let verified = false

  for (const candidate of candidates) {
    let publicKey: Uint8Array
    try {
      // /health prints the SPKI DER; the raw Ed25519 key is its final 32 bytes.
      const der = base64ToBytes(candidate.key)
      publicKey = der.length === 32 ? der : der.subarray(der.length - 32)
    } catch {
      return { ok: false, reason: "unsupported" }
    }

    if (validSignature(publicKey, payload, signature)) {
      verified = true
      break
    }
  }

  if (!verified) return { ok: false, reason: "signature" }

  const now = options.now ?? Math.floor(Date.now() / 1000)
  if (claims.exp <= now) return { ok: false, reason: "expired" }

  // The lease was stamped after this computer thinks it is: the clock here is behind, and the person can fix
  // that. It is not the lease's fault, so it gets its own reason and its own sentence. This check comes before
  // the ceiling: a clock two days behind makes every lease look two days longer, and the ceiling would blame the
  // lease for the clock.
  if (typeof claims.iat === "number" && claims.iat - now > MAX_CLOCK_SKEW_SECONDS) {
    return { ok: false, reason: "clock" }
  }

  if (claims.exp - now > MAX_LEASE_SECONDS) return { ok: false, reason: "lifetime" }

  if (options.hwid !== undefined && options.hwid !== claims.hwid) {
    return { ok: false, reason: "device" }
  }

  return { ok: true, claims, expiresAt: new Date(claims.exp * 1000) }
}
