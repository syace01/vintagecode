/**
 * A saved proxy that no longer answers must not hold the app: the boot drops it and relaunches on the
 * direct route. A route the console set is never dropped here, because the console owns that choice.
 */
export function savedRouteIsDead(
  applied: { proxy: string; saved: boolean } | undefined,
  alive: boolean,
) {
  return Boolean(applied?.saved) && !alive
}
