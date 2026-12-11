/**
 * The last `lines` lines of a log file. The reset log is a story of the current run, so an older
 * history is dropped on read: the dialog shows the last 50 lines and nothing else.
 */
export function tailLines(text: string, lines = 50) {
  const all = text.split(/\r?\n/)

  // A file that ends with a newline leaves one empty element; it is not a line.
  if (all.length > 1 && all[all.length - 1] === "") all.pop()

  if (all.length <= lines) return all.join("\n")

  return all.slice(-lines).join("\n")
}
