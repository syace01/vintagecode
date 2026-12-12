// Item 120 in UPGRADES.md: "Keep no email for gate users." A rule that lives in prose drifts. These cases
// read the schema and the worker source, so a later change that starts to collect an address fails here.
import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"

const root = `${import.meta.dir}/..`
const schema = readFileSync(`${root}/schema.sql`, "utf8")
const sources = readdirSync(`${root}/src`)
  .filter((name) => name.endsWith(".ts"))
  .map((name) => ({ name, text: readFileSync(`${root}/src/${name}`, "utf8") }))

describe("no email, for anyone", () => {
  test("the database has no email column", () => {
    expect(schema.toLowerCase()).not.toContain("email")
  })

  test("no source file names an email", () => {
    const named = sources.filter((file) => /email/i.test(file.text)).map((file) => file.name)

    expect(named).toEqual([])
  })

  test("the worker asks for nothing: no form and no input on any page", () => {
    const pages = sources.map((file) => file.text).join("\n")

    expect(pages).not.toContain("<input")
    expect(pages).not.toContain("<form")
  })
})
