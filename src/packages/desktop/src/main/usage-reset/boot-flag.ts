import { resetFlagged, withoutResetFlag } from "../../shared/reset-flag"

let requested = false

/**
 * Reads `--reset` once, at boot, and takes it out of the arguments. A reset relaunches the app with
 * the arguments it was started with, so a flag left in place would ask again on every boot.
 */
export function consumeResetFlag(argv: string[]) {
  requested = resetFlagged(argv)

  return requested ? withoutResetFlag(argv) : argv
}

/** True when this boot was started with `--reset`, before the flag was taken out. */
export function resetRequestedAtBoot() {
  return requested
}
