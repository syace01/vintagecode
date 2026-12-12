import { describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { spawnSync } from "node:child_process"
import { consoleScript, type ConsoleScriptOptions } from "./console-script"

const options: ConsoleScriptOptions = {
  cli: "C:\\Program Files\\Cloudflare\\Cloudflare WARP\\warp-cli.exe",
  probe: "C:\\Users\\almod\\AppData\\Local\\VintageCode\\cli\\1\\opencode-cli.exe",
  restart: {
    executable: "C:\\Users\\almod\\AppData\\Local\\VintageCode\\VintageCode.exe",
    args: ["--reset-report", "C:\\Users\\almod\\My Documents\\report.json"],
    directory: "C:\\Users\\almod\\AppData\\Local\\VintageCode",
  },
  port: 40000,
  automatic: false,
  needsInstall: false,
  pid: 4321,
  stateDirectory: "C:\\Users\\almod\\AppData\\Roaming\\VintageCode",
}

const script = consoleScript(options)

const powershell = process.platform === "win32" ? "powershell.exe" : null

describe("the reset console script", () => {
  // A console script with one quoting mistake never runs at all, and the app is already closed by
  // then. Parsing it is the only cheap way to see that before a real reset.
  test.skipIf(!powershell)("parses as PowerShell", () => {
    const dir = mkdtempSync(join(tmpdir(), "vc-reset-script-"))
    const file = join(dir, "reset.ps1")

    try {
      writeFileSync(file, script, "utf8")

      const result = spawnSync(
        powershell!,
        [
          "-NoProfile",
          "-Command",
          `$errors = $null; [System.Management.Automation.Language.Parser]::ParseFile('${file.replace(/'/g, "''")}', [ref]$null, [ref]$errors) | Out-Null; if ($errors.Count -gt 0) { $errors[0].Extent.StartLineNumber; $errors[0].Message; exit 1 }; exit 0`,
        ],
        { encoding: "utf8", timeout: 60_000 },
      )

      expect(result.stdout.trim(), result.stderr).toBe("")
      expect(result.status).toBe(0)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("names every stage the window shows", () => {
    for (const stage of [
      "checking the current route",
      "shutting the old session down",
      "clearing local session state",
      "rotating the tunnel",
      "relaunching VintageCode",
    ]) {
      expect(script).toContain(stage)
    }
  })

  test("a folder with an apostrophe survives the PowerShell quoting", () => {
    const quote = consoleScript({ ...options, stateDirectory: "C:\\Users\\Jo's files\\VintageCode" })

    expect(quote).toContain("$stateDirectory = 'C:\\Users\\Jo''s files\\VintageCode'")
  })

  test("the relaunched app leaves the console, so closing it does not kill the app", () => {
    expect(script).toContain("'/c start \"\" '")
  })

  // opencode-cli.exe is the image name of more than one product. A kill by name closed a second
  // app's session on this machine, so the match is on the app's own folder.
  test("stops only the engines that run from this app's folder", () => {
    expect(script).toContain("$_.CommandLine.IndexOf($stateDirectory")
    expect(script).not.toContain("Stop-Process -Name")
  })

  // Seen in a live run: the probe launcher exited, a child kept the pipe open, and the reset sat with
  // the app closed. The read needs its own clock.
  test("a probe read has a clock of its own", () => {
    expect(script).toContain("$stdout.Wait(5000)")
    expect(script).toContain("$stderr.Wait(5000)")
  })

  test("the outcome is written once, for the boot that follows", () => {
    expect(script.match(/\$report\.via = \$routeVia/g)?.length).toBe(1)
    expect(script).toContain("$reportFile")
    expect(script).toContain("usage-reset.lock")
  })
})
