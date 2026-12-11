/**
 * A long session can hold on to memory that was never given back, and the first sign is the machine starting to
 * swap. The app sums the memory of its own processes and says so once, above 2 GB, so the log names the cause
 * before a person reports a slow app.
 *
 * The warning clears only after the number drops well below the line: a value that sits at the line would
 * otherwise log on every check.
 */
export const MEMORY_WARN_BYTES = 2 * 1024 ** 3

export const MEMORY_CLEAR_BYTES = 1.6 * 1024 ** 3

export type MemoryState = { readonly warning: boolean }

export const INITIAL_MEMORY_STATE: MemoryState = Object.freeze({ warning: false })

/** `app.getAppMetrics()` reports kilobytes per process; a process that reports nothing counts as zero. */
export function workingSetBytes(metrics: ReadonlyArray<{ memory?: { workingSetSize?: number } }>): number {
  return metrics.reduce((sum, metric) => sum + (metric.memory?.workingSetSize ?? 0) * 1024, 0)
}

/** Answers whether this reading should be logged, and the state to carry to the next one. */
export function memoryNotice(
  state: MemoryState,
  bytes: number,
  limits: { warn?: number; clear?: number } = {},
): { state: MemoryState; warn: boolean } {
  const warnAt = limits.warn ?? MEMORY_WARN_BYTES
  const clearAt = limits.clear ?? MEMORY_CLEAR_BYTES

  if (bytes >= warnAt) return { state: { warning: true }, warn: !state.warning }
  if (bytes <= clearAt) return { state: INITIAL_MEMORY_STATE, warn: false }

  return { state, warn: false }
}
