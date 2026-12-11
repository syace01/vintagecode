import { describe, expect, test } from "bun:test"
import { HEALTH_LINES, healthLines } from "./health"

const input = {
  version: "1.2.3",
  packaged: true,
  platform: "win32",
  arch: "x64",
  userData: "C:\\Users\\me\\AppData\\Roaming\\VintageCode",
  logs: "C:\\Users\\me\\AppData\\Roaming\\VintageCode\\logs",
}

describe("the start-of-run health lines", () => {
  test("there are four of them, each with its own label", () => {
    const lines = healthLines(input)

    expect(lines).toHaveLength(HEALTH_LINES)
    expect(lines.map((line) => line.split(":")[0])).toEqual([
      "health app",
      "health system",
      "health data folder",
      "health log folder",
    ])
  })

  test("the build and its packaging are on the first line", () => {
    expect(healthLines(input)[0]).toBe("health app: 1.2.3 packaged")
    expect(healthLines({ ...input, packaged: false })[0]).toBe("health app: 1.2.3 development")
  })

  test("the machine is on the second line and the two folders follow", () => {
    const lines = healthLines(input)

    expect(lines[1]).toBe("health system: win32 x64")
    expect(lines[2]).toEndWith("Roaming\\VintageCode")
    expect(lines[3]).toEndWith("\\logs")
  })

  test("no line carries a key, a token or a secret", () => {
    for (const line of healthLines(input)) expect(line).not.toMatch(/sk-|Bearer|secret|token/i)
  })
})
