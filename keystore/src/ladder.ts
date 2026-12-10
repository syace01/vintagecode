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
export function nextStep(checkpoints: number, expired: boolean) {
  return Math.min((expired ? 0 : Math.max(checkpoints, 0)) + 1, TIERS.length)
}

export function ladder(checkpoints: number): Ladder {
  const step = Math.min(Math.max(Math.trunc(checkpoints), 0), TIERS.length)

  return {
    checkpoints: step,
    tierMax: TIERS.length,
    hours: step === 0 ? 0 : TIERS[step - 1],
    nextHours: step < TIERS.length ? TIERS[step] : 0,
    steps: [...TIERS],
  }
}
