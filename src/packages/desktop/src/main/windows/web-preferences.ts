/**
 * The three settings every app window needs, in one place so a new window cannot be made without them.
 *
 * `sandbox` runs the page in Chromium's sandbox: no Node, no file system, no direct IPC. `contextIsolation` keeps
 * the preload's objects apart from the page, so a script on the page cannot reach into them. `nodeIntegration` off
 * is the old switch that would hand the page `require`, and it stays off explicitly rather than by default.
 *
 * A window that needs more settings spreads this first and adds its own after; none of the three can be turned off
 * by a caller, because there is no argument for them.
 */
export function secureWebPreferences(preload: string) {
  return {
    preload,
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
  } as const
}
