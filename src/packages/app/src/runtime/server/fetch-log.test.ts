import { describe, expect, test } from "bun:test"
import { withRequestLog } from "./fetch-log"

function setup(handlers: Array<() => Promise<Response>>) {
  const lines: string[] = []
  let clock = 0
  let index = 0

  const impl = ((input: RequestInfo | URL, init?: RequestInit) => {
    const handler = handlers[Math.min(index++, handlers.length - 1)]!
    clock += 12

    return handler().then((response) => {
      void input
      void init

      return response
    })
  }) as typeof globalThis.fetch

  return {
    lines,
    fetch: withRequestLog(impl, (line) => lines.push(line), () => clock),
  }
}

describe("one line per request", () => {
  test("a request that answers writes its status and time", async () => {
    const app = setup([() => Promise.resolve(new Response("ok", { status: 201 }))])

    await app.fetch("http://127.0.0.1:40000/api/session?limit=5")

    expect(app.lines).toHaveLength(1)
    expect(app.lines[0]).toMatch(/^api #1 GET \/api\/session\?limit=5 201 \d+ ms$/)
  })

  test("a request that fails writes one line and the error still reaches the caller", async () => {
    const app = setup([() => Promise.reject(new TypeError("fetch failed"))])

    await expect(app.fetch("http://127.0.0.1:40000/api/view")).rejects.toThrow("fetch failed")

    expect(app.lines).toHaveLength(1)
    expect(app.lines[0]).toInclude("failed (TypeError)")
  })

  test("every call gets its own number, and only one line", async () => {
    const app = setup([() => Promise.resolve(new Response("ok"))])

    await app.fetch("http://127.0.0.1:40000/a", { method: "post" })
    await app.fetch(new Request("http://127.0.0.1:40000/b", { method: "DELETE" }))

    expect(app.lines).toHaveLength(2)
    expect(app.lines[0]).toStartWith("api #1 POST /a 200")
    expect(app.lines[1]).toStartWith("api #2 DELETE /b 200")
  })

  test("a logger that throws does not fail the request", async () => {
    const impl = (() => Promise.resolve(new Response("ok"))) as unknown as typeof globalThis.fetch
    const fetchWithLog = withRequestLog(impl, () => {
      throw new Error("logger broken")
    })

    await expect(fetchWithLog("http://127.0.0.1:40000/a")).resolves.toBeInstanceOf(Response)
  })

  test("a long address is cut, and the host is not in the line", async () => {
    const app = setup([() => Promise.resolve(new Response("ok"))])
    const long = `http://127.0.0.1:40000/api/session?q=${"x".repeat(300)}`

    await app.fetch(long)

    expect(app.lines[0]).not.toInclude("127.0.0.1")
    expect(app.lines[0]).toInclude("…")
  })
})
