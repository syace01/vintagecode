import { expect, test } from "bun:test"
import { keptStages, parseCliVersion, stageName } from "./cli-version"

/**
 * The version a bundled CLI reports, and the folder each version is staged into. A CLI that prints nothing is the shape a
 * missing or broken executable leaves behind, so it must fail loudly here rather than become the version `""`.
 */
test("the version is the last word after ` v`", () => {
  expect(parseCliVersion("opencode v1.2.3\n")).toBe("1.2.3\n")
  expect(parseCliVersion("some line\nopencode v2.0.0")).toBe("2.0.0")
})

test("output with no marker is taken whole", () => {
  expect(parseCliVersion("1.2.3")).toBe("1.2.3")
})

test("empty output fails instead of becoming an empty version", () => {
  expect(() => parseCliVersion("")).toThrow("V2 CLI did not provide a version")
})

test("a marker with nothing after it fails too", () => {
  expect(() => parseCliVersion("opencode v")).toThrow("V2 CLI did not provide a version")
})

test("a stage name is safe on every filesystem", () => {
  expect(stageName("1.2.3", "arm64")).toBe("1.2.3-arm64")
  expect(stageName("2.4.0-dev.1+build/2", "x64")).toBe("2.4.0-dev.1-build-2-x64")
  expect(stageName("1.0.0", "x64")).not.toContain("/")
})

test("the stage being replaced stays, so a running copy is not deleted under itself", () => {
  expect(keptStages("2.0.0", "1.9.0", "x64")).toEqual(["2.0.0-x64", "1.9.0-x64"])
  expect(keptStages("2.0.0", "2.0.0", "x64")).toEqual(["2.0.0-x64"])
  expect(keptStages("2.0.0", undefined, "x64")).toEqual(["2.0.0-x64"])
})
