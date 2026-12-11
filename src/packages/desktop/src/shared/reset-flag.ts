/** Support starts the app with this flag to open the reset confirmation at boot. */
export const RESET_FLAG = "--reset"

/** True when the app was started with `--reset`. The flag asks; it never resets by itself. */
export function resetFlagged(argv: readonly string[]) {
  return argv.includes(RESET_FLAG)
}

/** The same arguments without the flag, so a relaunch does not carry it into the next boot. */
export function withoutResetFlag(argv: readonly string[]) {
  return argv.filter((arg) => arg !== RESET_FLAG)
}
