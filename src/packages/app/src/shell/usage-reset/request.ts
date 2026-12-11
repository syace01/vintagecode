/**
 * One way to ask for a reset. The corner pill owns the machine and the dialog, so the Help menu and
 * any other caller only announce the wish; the pill answers it with the confirmation.
 */
const listeners = new Set<() => void>()

export function onUsageResetRequest(listener: () => void) {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

export function requestUsageReset() {
  listeners.forEach((listener) => listener())
}
