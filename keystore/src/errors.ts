/**
 * Every error this worker can answer with, in one list.
 *
 * The app shows a sentence for a code, so a code that is not here has no sentence and lands as "something went
 * wrong". One list means a new error cannot be added without a name being chosen for it, and a test checks that
 * the worker's source uses no name outside this list and leaves none of them unused.
 */
export const ERROR_CODES = [
  "bad_request",
  "device",
  "disabled",
  "expired",
  "gate_unconfigured",
  "invalid_key",
  "method_not_allowed",
  "no_seat",
  "no_seats",
  "not_found",
  "revoked",
  "server",
  "too_large",
  "too_many",
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

/** The wire form: `not_found` becomes `E-NOT_FOUND`, which the app maps to one sentence. */
export function errorCode(error: string) {
  return "E-" + error.toUpperCase()
}

export function knownError(error: string): error is ErrorCode {
  return (ERROR_CODES as readonly string[]).includes(error)
}
