/** The viewer shows this many lines at most. A full day of logs is far longer. */
export const MAX_LOG_VIEW_LINES = 500

/** The last `max` lines of a log, so the newest line is on screen and the oldest is cut. */
export function tailLines(text: string, max = MAX_LOG_VIEW_LINES) {
  const lines = text.split(/\r?\n/)

  // A text that ends with a newline leaves one empty line at the end; it is not a line of the log.
  const kept = lines.length > 0 && lines[lines.length - 1] === "" ? lines.slice(0, -1) : lines

  if (kept.length <= max) return kept.join("\n")

  return kept.slice(-max).join("\n")
}
