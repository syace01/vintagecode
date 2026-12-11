/**
 * Whether the developer tools may open.
 *
 * A released build has no use for them, and an open inspector is a place where a person can run any code in the
 * app's own page: read the stored key, call the local server, change what the window shows. So a packaged app
 * keeps them shut, and only a development build opens them.
 *
 * `VINTAGECODE_DEVTOOLS=1` is the way back for one support call, and it has to be set before the app starts, so
 * a user cannot reach it by accident.
 */
export function devToolsAllowed(packaged: boolean, override = process.env.VINTAGECODE_DEVTOOLS) {
  if (override === "1" || override === "true") return true

  return !packaged
}
