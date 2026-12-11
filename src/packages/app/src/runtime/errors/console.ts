/**
 * The desktop renderer's console is copied into `renderer.log` by electron-log, which prints a second argument
 * as `[object Object]` and keeps a newline inside a string. Both make a log unreadable: the first hides what
 * happened, the second turns one event into several lines. Every argument is written as one short text here,
 * before the log sees it.
 */
const MAX_ARG = 500

export function formatConsoleArg(value: unknown): string {
  if (typeof value === "string") return collapse(value)
  if (value instanceof Error) return collapse(`${value.name}: ${value.message}`)
  if (value === undefined) return "undefined"
  if (value === null) return "null"
  if (typeof value === "object") return JSON.stringify(value, replacer) ?? String(value)

  return String(value)
}

/** Joins a console call's arguments into one line, the way a person would read it. */
export function formatConsoleArgs(args: readonly unknown[]): string {
  return args.map(formatConsoleArg).join(" ").slice(0, MAX_ARG * 2)
}

function collapse(text: string) {
  return text.replace(/\s*\r?\n\s*/g, " ")
}

/** Dates and big numbers can make JSON throw; a plain value is better than a lost log line. */
function replacer(_key: string, value: unknown) {
  if (typeof value === "bigint") return value.toString()
  if (value instanceof Error) return `${value.name}: ${value.message}`
  if (typeof value === "function") return "[function]"

  return value
}

type ConsoleLike = Pick<Console, "log" | "warn" | "error" | "info" | "debug">

/**
 * Wraps the console methods the log copies, so each call reaches it as one readable line. Returns a function
 * that puts the original methods back.
 */
export function installConsoleFormat(target: ConsoleLike) {
  const original = { log: target.log, warn: target.warn, error: target.error, info: target.info, debug: target.debug }

  for (const name of Object.keys(original) as Array<keyof typeof original>) {
    target[name] = (...args: unknown[]) => {
      const write = original[name] as (...values: unknown[]) => void
      write.call(target, formatConsoleArgs(args))
    }
  }

  return () => {
    for (const name of Object.keys(original) as Array<keyof typeof original>) target[name] = original[name]
  }
}
