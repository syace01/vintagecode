/** The command palette gets one hint per person, then the flag stays and it never shows again. */
const KEY = "hints.palette"

type Store = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

function store(): Store | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage
  } catch {
    return undefined
  }
}

/** True while the hint has not been shown. A storage that throws counts as "shown", so it cannot repeat. */
export function paletteHintDue(storage: Store | undefined = store()): boolean {
  try {
    return storage?.getItem(KEY) !== "1"
  } catch {
    return false
  }
}

export function markPaletteHintShown(storage: Store | undefined = store()): void {
  try {
    storage?.setItem(KEY, "1")
  } catch {
    // A blocked storage means the hint may show again next start; nothing else depends on it.
  }
}
