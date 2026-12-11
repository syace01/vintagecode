import { describe, expect, test } from "bun:test"
import { pushRecent, RECENT_LIMIT } from "./models"

const model = (id: string) => ({ providerID: "openai", modelID: id })
const ids = (list: ReturnType<typeof pushRecent>) => list.map((item) => item.modelID)

describe("the recent model list", () => {
  test("puts the newest pick first", () => {
    expect(ids(pushRecent([model("gpt-4")], model("gpt-5")))).toEqual(["gpt-5", "gpt-4"])
  })

  test("a pick already in the list moves to the front and is not copied", () => {
    const list = pushRecent([model("a"), model("b"), model("c")], model("c"))

    expect(ids(list)).toEqual(["c", "a", "b"])
    expect(list).toHaveLength(3)
  })

  test("the list never grows past its limit", () => {
    let list: ReturnType<typeof pushRecent> = []

    for (let index = 0; index < RECENT_LIMIT + 4; index++) list = pushRecent(list, model(`m${index}`))

    expect(list).toHaveLength(RECENT_LIMIT)
    expect(ids(list)[0]).toBe(`m${RECENT_LIMIT + 3}`)
    expect(ids(list)).not.toInclude("m0")
  })

  test("the limit can be the three of the backlog line", () => {
    let list: ReturnType<typeof pushRecent> = []

    for (const id of ["a", "b", "c", "d"]) list = pushRecent(list, model(id), 3)

    expect(ids(list)).toEqual(["d", "c", "b"])
  })

  test("the same model twice in a row leaves the list alone", () => {
    const once = pushRecent([model("a")], model("b"))

    expect(ids(pushRecent(once, model("b")))).toEqual(["b", "a"])
  })
})
