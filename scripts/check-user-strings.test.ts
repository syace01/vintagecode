import { describe, expect, test } from "bun:test"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { findText } from "./check-user-strings"

describe("the user-string rule", () => {
  test("text between tags is reported", () => {
    expect(findText("view.tsx", "<p>Your key has ended</p>")).toEqual([
      { file: "view.tsx", line: 1, text: "Your key has ended" },
    ])
  })

  test("a title, a placeholder or an aria-label with words is reported", () => {
    const findings = findText(
      "view.tsx",
      ['<button title="Close the gate" />', '<input placeholder="Paste your key" />', '<img alt="VintageCode" />'].join(
        "\n",
      ),
    )

    expect(findings.map((item) => item.line)).toEqual([1, 2, 3])
  })

  test("a translated string is not reported", () => {
    expect(findText("view.tsx", '<p>{language.t("license.ended")}</p>')).toEqual([])
  })

  test("a tag, a class name and a URL between tags are not reported", () => {
    const source = [
      "<></>",
      '<div class="nav">',
      "<span>/v1/gate/workink/start?uid=</span>",
      "<span>https://vintagecode.pages.dev</span>",
      "<span>{count}</span>",
    ].join("\n")

    expect(findText("view.tsx", source)).toEqual([])
  })

  test("a comment is not a user string", () => {
    const source = ["// a link > opens here <", " * the gate shows > this text <", "/* > also a comment < */"].join("\n")

    expect(findText("view.tsx", source)).toEqual([])
  })

  test("every view the app ships holds no user text of its own", () => {
    // The same walk the script does, so a new screen is covered the moment it is saved.
    const root = join(import.meta.dir, "..", "src", "packages", "desktop", "src", "renderer")

    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name)

        if (statSync(path).isDirectory()) return walk(path)

        return name.endsWith(".tsx") && !name.endsWith(".test.tsx") ? [path] : []
      })

    const files = walk(root)
    const findings = files.flatMap((path) => findText(path, readFileSync(path, "utf8")))

    expect(files.length).toBeGreaterThan(3)
    expect(findings).toEqual([])
  })
})
