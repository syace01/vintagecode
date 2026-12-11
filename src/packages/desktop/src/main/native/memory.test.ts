import { describe, expect, test } from "bun:test"
import {
  INITIAL_MEMORY_STATE,
  MEMORY_CLEAR_BYTES,
  MEMORY_WARN_BYTES,
  memoryNotice,
  workingSetBytes,
  type MemoryState,
} from "./memory"

const GB = 1024 ** 3

function run(readings: number[], limits?: { warn?: number; clear?: number }) {
  let state: MemoryState = INITIAL_MEMORY_STATE
  const warned: number[] = []

  for (const bytes of readings) {
    const next = memoryNotice(state, bytes, limits)
    state = next.state
    if (next.warn) warned.push(bytes)
  }

  return { warned, state }
}

describe("the memory watchdog", () => {
  test("says nothing while the app is under 2 GB", () => {
    expect(run([0.5 * GB, 1.2 * GB, 1.9 * GB]).warned).toEqual([])
  })

  test("warns once when the app passes 2 GB", () => {
    expect(run([1.9 * GB, 2.1 * GB, 2.4 * GB, 2.9 * GB]).warned).toEqual([2.1 * GB])
  })

  test("the warning is logged once per crossing, not on every check", () => {
    const { warned, state } = run([2.2 * GB, 2.0 * GB, 2.5 * GB])

    expect(warned).toEqual([2.2 * GB])
    expect(state.warning).toBe(true)
  })

  test("a drop below the line allows a new warning later", () => {
    const { warned } = run([2.2 * GB, 1.5 * GB, 2.3 * GB])

    expect(warned).toEqual([2.2 * GB, 2.3 * GB])
  })

  test("a value between the two lines keeps the state it had", () => {
    expect(memoryNotice({ warning: true }, 1.8 * GB).state.warning).toBe(true)
    expect(memoryNotice({ warning: false }, 1.8 * GB).state.warning).toBe(false)
  })

  test("the lines are the ones the backlog asks for", () => {
    expect(MEMORY_WARN_BYTES).toBe(2 * GB)
    expect(MEMORY_CLEAR_BYTES).toBeLessThan(MEMORY_WARN_BYTES)
  })

  test("a reading from getAppMetrics counts kilobytes, and a missing one counts zero", () => {
    expect(
      workingSetBytes([{ memory: { workingSetSize: 1024 } }, { memory: { workingSetSize: 512 } }, {}, { memory: {} }]),
    ).toBe((1024 + 512) * 1024)
  })
})
