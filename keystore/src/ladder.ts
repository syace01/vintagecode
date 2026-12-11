// The gate ladder. One completed Work.ink gate mints a 24-hour key; a second grows it to 36 hours,
// a third to 42. The app renders these numbers as pills, so the server owns them.
export const TIERS = [24, 36, 42] as const

export type Ladder = {
  checkpoints: number
  tierMax: number
  hours: number
  nextHours: number
  steps: number[]
}

// A device whose last key has already expired starts the ladder over: renewing is another free
// gate, and the first gate of a new key should pay 24 hours, not hand out the old top tier.
export function nextStep(checkpoints: number, expired: boolean, tiers: readonly number[] = TIERS) {
  return Math.min((expired ? 0 : Math.max(checkpoints, 0)) + 1, tiers.length)
}

// The tiers can come from the environment, so a price or duration change is a deploy setting and not
// a code change. A bad value falls back to 24, 36, 42.
export function parseTiers(value: string | undefined): readonly number[] {
  const hours = (value ?? "")
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((part) => Number.isFinite(part) && part > 0 && part <= 24 * 30)

  return hours.length > 0 ? hours : TIERS
}

export function ladder(checkpoints: number, tiers: readonly number[] = TIERS): Ladder {
  const step = Math.min(Math.max(Math.trunc(checkpoints), 0), tiers.length)

  return {
    checkpoints: step,
    tierMax: tiers.length,
    hours: step === 0 ? 0 : tiers[step - 1]!,
    nextHours: step < tiers.length ? tiers[step]! : 0,
    steps: [...tiers],
  }
}
