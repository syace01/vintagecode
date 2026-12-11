// The hidden `--gate-reset` launch flag. It exists so a test can reach the first-run gate without
// digging the licence keys out of the renderer's storage by hand. It is deliberately not in the
// help text and not on any menu.

const flag = "--gate-reset"

/** True when the arguments carry `--gate-reset`, on its own and with no value. */
export function gateResetFlagged(argv: readonly string[]) {
  return argv.includes(flag)
}
