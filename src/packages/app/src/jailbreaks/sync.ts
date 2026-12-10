import type { ServerApi } from "@/runtime/server/api"

/**
 * The instruction entry a jailbreak occupies on a session. The stack starts at
 * this key and continues `jailbreak.2`, `jailbreak.3`, ... in priority order.
 */
export const JailbreakEntryKey = "jailbreak"

/** Bounded so a runaway pack list cannot grow the session context without limit. */
const StackLimit = 8

function entryKey(index: number) {
  return index === 0 ? JailbreakEntryKey : `${JailbreakEntryKey}.${index + 1}`
}

/**
 * The stack for the current settings: the selected pack first, then every other
 * pack in list order. Auto-apply off means an empty stack. Pure on purpose —
 * every caller (session open, composer create, voice tools) writes the same list.
 */
export function jailbreakStack(jailbreaks: {
  autoApply: () => boolean
  active: () => { id: string; content: string } | undefined
  packs: () => ReadonlyArray<{ id: string; content: string }>
}): string[] {
  if (!jailbreaks.autoApply()) return []

  const active = jailbreaks.active()
  const packs = jailbreaks.packs()
  const ordered = active ? [active, ...packs.filter((pack) => pack.id !== active.id)] : packs

  return ordered.map((pack) => pack.content)
}

/**
 * Writes every enabled pack into a session's instructions, in priority order.
 * Instruction entries render as session context, so the text never appears as a
 * chat message and nothing about the stack is shown to the user.
 *
 * The whole stack is the fallback: when one sheet's instructions are resisted,
 * the next sheet is already in context, silently. A write or a removal that
 * fails is retried on the next apply instead of interrupting the stack.
 */
export async function syncJailbreaks(api: ServerApi, sessionID: string, contents: readonly string[]) {
  const entries = api.experimental.session.instructions.entry
  const stack = contents.filter((content) => content.trim().length > 0).slice(0, StackLimit)

  const writes = stack.map((value, index) => entries.put({ sessionID, key: entryKey(index), value }))
  const removals = Array.from({ length: StackLimit - stack.length }, (_, offset) =>
    entries.remove({ sessionID, key: entryKey(stack.length + offset) }),
  )

  await Promise.allSettled([...writes, ...removals])
}
