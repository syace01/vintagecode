import { redactSecrets } from "@/runtime/redact"

/**
 * An error nobody caught is the one that is hardest to find later, so it goes to the log with its name and
 * first stack line. Anything the person typed can be inside a message, so every line is redacted first.
 */
const MAX_LINE = 2_000

const STACK_LINES = 3

export type ErrorTarget = {
  addEventListener: (type: string, listener: (event: unknown) => void) => void
  removeEventListener: (type: string, listener: (event: unknown) => void) => void
}

function text(value: unknown): string | undefined {
  if (typeof value === "string") return value
  if (value instanceof Error) return `${value.name}: ${value.message}`

  return
}

function stackOf(value: unknown): string | undefined {
  if (!(value instanceof Error) || !value.stack) return

  // The first lines name the place; the whole trace can hold a typed value in a frame's arguments.
  return value.stack
    .split("\n")
    .slice(1, 1 + STACK_LINES)
    .map((line) => line.trim())
    .join(" | ")
}

/** One log line for a rejection: its name, message and the first frames, cleaned and cut to a sane length. */
export function describeRejection(reason: unknown): string {
  const head = text(reason) ?? "unknown reason"
  const stack = stackOf(reason)
  const line = redactSecrets(stack ? `${head} at ${stack}` : head)

  return line.length > MAX_LINE ? `${line.slice(0, MAX_LINE)}…` : line
}

/** One log line for an uncaught error event: the error when there is one, else the event's message. */
export function describeError(error: unknown, message?: string): string {
  return describeRejection(error ?? message ?? "unknown error")
}

type RejectionEvent = { reason?: unknown }
type ErrorEvent = { error?: unknown; message?: string }

/**
 * Logs every unhandled rejection and uncaught error in this window, once each, through `log`. Returns the
 * function that removes both listeners, so a reload or a test leaves nothing behind.
 */
export function installErrorLog(target: ErrorTarget, log: (line: string) => void) {
  const onRejection = (event: unknown) => {
    if (typeof event !== "object" || event === null) return log(describeRejection(event))
    log(describeRejection((event as RejectionEvent).reason))
  }

  const onError = (event: unknown) => {
    const item = typeof event === "object" && event !== null ? (event as ErrorEvent) : undefined
    // A missing image or a failed script load also fires `error`; only a real error has a place in the log.
    if (item && item.error === undefined && item.message === undefined) return
    log(describeError(item?.error, item?.message))
  }

  target.addEventListener("unhandledrejection", onRejection)
  target.addEventListener("error", onError)

  return () => {
    target.removeEventListener("unhandledrejection", onRejection)
    target.removeEventListener("error", onError)
  }
}
