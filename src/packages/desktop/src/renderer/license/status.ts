import { LICENSE_KEYS, LICENSE_PUBLIC_KEY, STORAGE } from "./config"
import { remaining } from "./display"
import { verifyLease } from "./verify"

/** What a status bar needs from the lease. It holds no key, no signature and no device id. */
export type LicenseStatus = { hours: number; minutes: number; expired: boolean }

/** The lease this window holds, read and checked. `undefined` means no key was ever stored here. */
export async function licenseStatus(now = Date.now()): Promise<LicenseStatus | undefined> {
  const stored = localStorage.getItem(STORAGE.lease)
  const hwid = localStorage.getItem(STORAGE.device)

  if (!stored || !hwid) return undefined

  const result = await verifyLease(stored, LICENSE_PUBLIC_KEY, { hwid, keys: LICENSE_KEYS })

  if (!result.ok) return { hours: 0, minutes: 0, expired: true }

  const left = remaining(result.claims.exp, now)

  return { hours: left.hours, minutes: left.minutes, expired: left.expired }
}
