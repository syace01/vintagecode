/**
 * A plugin can fail in a way that stops the app from reaching a usable window — a bad bundle, a throw at import
 * time, a loop. Safe mode starts the app with no plugins at all, so a person can still get in and turn the
 * plugin off. It is one flag and one environment variable, and neither is set by default.
 */
export const SAFE_MODE_FLAG = "--safe-mode"

export const SAFE_MODE_ENV = "VINTAGECODE_SAFE_MODE"

export function safeMode(
  argv: readonly string[] = process.argv,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (argv.includes(SAFE_MODE_FLAG)) return true
  const value = env[SAFE_MODE_ENV]?.trim().toLowerCase()

  return value === "1" || value === "true" || value === "yes"
}
