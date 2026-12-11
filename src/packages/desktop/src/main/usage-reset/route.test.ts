import { describe, expect, test } from "bun:test"
import { savedRouteIsDead } from "./route"

describe("the route a reset saved", () => {
  test("a saved route that does not answer is dropped, so the next boot goes direct", () => {
    expect(savedRouteIsDead({ proxy: "http://127.0.0.1:40000", saved: true }, false)).toBe(true)
  })

  test("a saved route that answers is kept", () => {
    expect(savedRouteIsDead({ proxy: "http://127.0.0.1:40000", saved: true }, true)).toBe(false)
  })

  test("a route the console set is never dropped, even when nothing answers", () => {
    expect(savedRouteIsDead({ proxy: "http://127.0.0.1:40000", saved: false }, false)).toBe(false)
  })

  test("no route at all is nothing to drop", () => {
    expect(savedRouteIsDead(undefined, false)).toBe(false)
  })
})
