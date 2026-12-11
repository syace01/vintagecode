/** The key line a status bar shows. Plain words, because it sits in a corner and is read at a glance. */
export function keyLabel(status: { hours: number; minutes: number; expired: boolean } | undefined) {
  if (!status) return "no key"
  if (status.expired) return "key ended"

  return `key ${status.hours} h ${String(status.minutes).padStart(2, "0")} m`
}
