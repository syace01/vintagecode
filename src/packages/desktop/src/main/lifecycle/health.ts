/**
 * The first thing support reads: what build this is, on what machine, and where its files live. Four lines, one
 * fact each, written before any window opens so a report that arrives with nothing else still says where to look.
 */
export type HealthInput = {
  version: string
  packaged: boolean
  platform: string
  arch: string
  userData: string
  logs: string
}

export const HEALTH_LINES = 4

export function healthLines(input: HealthInput): string[] {
  return [
    `health app: ${input.version} ${input.packaged ? "packaged" : "development"}`,
    `health system: ${input.platform} ${input.arch}`,
    `health data folder: ${input.userData}`,
    `health log folder: ${input.logs}`,
  ]
}
