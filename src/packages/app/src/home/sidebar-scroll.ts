/**
 * The home panel's scroll offset, kept across restarts. The projects and the sessions share one
 * scroller, so one number brings both back where the person left them.
 */
const KEY = "home.scrollTop"

const WRITE_DELAY_MS = 250

type Store = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

let timer: ReturnType<typeof setTimeout> | undefined

let pending: number | undefined

function store(): Store | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage
  } catch {
    // A blocked storage throws on the read of `localStorage` itself.
    return undefined
  }
}

/** A saved offset to start from: a whole number, never negative, and `0` when nothing usable is stored. */
export function homeScrollTop(storage: Store | undefined = store()): number {
  try {
    const raw = storage?.getItem(KEY)
    const value = raw === null || raw === undefined ? Number.NaN : Number(raw)

    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
  } catch {
    return 0
  }
}

export function saveHomeScrollTop(top: number, storage: Store | undefined = store()): void {
  // A NaN or a negative offset would come back as a jump, so it is not written at all.
  if (!storage || !Number.isFinite(top) || top < 0) return

  try {
    storage.setItem(KEY, String(Math.floor(top)))
  } catch {
    // A full or blocked storage keeps the app running; the offset is a convenience.
  }
}

/** One write per pause: a wheel gesture sends dozens of scroll events, not dozens of writes. */
export function scheduleHomeScrollTop(top: number, storage: Store | undefined = store()): void {
  pending = top

  if (timer !== undefined) return

  timer = setTimeout(() => {
    timer = undefined

    if (pending === undefined) return

    saveHomeScrollTop(pending, storage)
    pending = undefined
  }, WRITE_DELAY_MS)
}

/** A test or a restart may drop a waiting write; nothing is stored after this. */
export function cancelHomeScrollTop(): void {
  if (timer !== undefined) clearTimeout(timer)

  timer = undefined
  pending = undefined
}
