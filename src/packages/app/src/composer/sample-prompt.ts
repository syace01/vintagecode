/**
 * The example a new person sees in the empty composer: a real, small request, so the first thing on
 * screen is something to try rather than a blank box. It changes daily and never depends on the network.
 */
const EXAMPLES = [
  "add a test for the parser",
  "explain this file",
  "find the slow part",
  "rename this function everywhere",
] as const

/** The example for a day: the same one all day, the next one tomorrow. */
export function samplePrompt(now: Date = new Date()): string {
  const start = new Date(now.getFullYear(), 0, 0)
  const day = Math.floor((now.getTime() - start.getTime()) / 86_400_000)

  return EXAMPLES[((day % EXAMPLES.length) + EXAMPLES.length) % EXAMPLES.length]!
}

export const SAMPLE_PROMPTS = EXAMPLES
