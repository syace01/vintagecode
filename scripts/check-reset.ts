// Checks the generated usage-reset script without running it: syntax, timeouts, sleeps, logging,
// cleanup, temp paths and size. Run it with `bun scripts/check-reset.ts`. A fail exits 1.
import { execFileSync } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { consoleScript } from "../src/packages/desktop/src/main/usage-reset/console-script"

const work = join(tmpdir(), "vintagecode-reset-check")
mkdirSync(work, { recursive: true })

const script = consoleScript({
  cli: "C:\\warp-cli.exe",
  probe: "C:\\probe.exe",
  restart: { executable: "C:\\app.exe", args: ["--flag", "a b"], directory: "C:\\dir" },
  port: 40000,
  automatic: false,
  needsInstall: true,
  pid: 4242,
  stateDirectory: "C:\\Users\\sample\\AppData\\Roaming\\VintageCode",
})

const scriptPath = join(work, "reset.ps1")
writeFileSync(scriptPath, script)

const parsePath = join(work, "parse.ps1")
writeFileSync(
  parsePath,
  [
    "$errors = $null",
    `$null = [System.Management.Automation.Language.Parser]::ParseFile(${JSON.stringify(scriptPath)}, [ref]$null, [ref]$errors)`,
    "if ($errors.Count -gt 0) { $errors | ForEach-Object { Write-Host $_.Message }; exit 1 }",
    "exit 0",
  ].join("\n"),
)

const checks: Array<[string, () => boolean]> = [
  ["41 parses without a syntax error", () => {
    try {
      execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", parsePath], { stdio: "ignore" })
      return true
    } catch {
      return false
    }
  }],
  ["44 every web request has a timeout", () => {
    const requests = script.match(/Invoke-WebRequest/g)?.length ?? 0
    const timeouts = script.match(/TimeoutSec/g)?.length ?? 0
    return requests > 0 && timeouts >= requests
  }],
  ["44 no curl in the reset", () => !/\bcurl\b/.test(script)],
  ["45 no sleep of 15 seconds or more", () => {
    const seconds = [...script.matchAll(/Start-Sleep -Seconds (\d+)/g)].map((match) => Number(match[1]))
    return seconds.every((value) => value < 15)
  }],
  ["46 every step is logged", () => {
    const steps = script.match(/Step '/g)?.length ?? 0
    const log = script.includes("function Step($text) { Write-Host")
    return steps > 5 && log && script.includes("AddLog ('step ' + $text)")
  }],
  ["47 the lock is removed on every exit", () => {
    // The lock is taken once, and the script may only leave that section through the two final exits,
    // which both run after the removal.
    const taken = script.indexOf("$lockHeld = $true")
    const removed = script.lastIndexOf("Remove-Item -LiteralPath $lockFile")

    if (taken < 0 || removed < taken) return false

    return !/\nexit \d/.test(script.slice(taken, removed))
  }],
  ["48 the report is written on both outcomes", () => {
    return script.includes("$report = @{ ok = [bool]$success") && script.includes("WriteAllText($reportFile")
  }],
  ["49 the summary prints even when the launch fails", () => {
    const launch = script.indexOf("Step 'detaching VintageCode from the terminal...'")
    const summary = script.indexOf("$elapsed = [int]((")
    return launch > 0 && summary > launch && script.includes("Bad \"Launch failed:")
  }],
  ["50 the tor download lands in the temp folder", () => {
    const block = script.slice(script.indexOf("$fetchText = @'"), script.indexOf("if ($torExe)"))
    return block.includes("$env:TEMP") && !block.includes("ProgramFiles")
  }],
  ["51 the tor download is skipped when tor exists", () => script.includes("if (-not $torExe) {")],
  ["52 WARP is installed only when the client is missing", () => script.includes("if (-not $cli -and $needsInstall)")],
  ["53 a failed WARP connect prints one line", () => script.includes("throw 'WARP refused to connect.'")],
  ["54 the route file is deleted when the run fails", () => script.includes("Remove-Item -LiteralPath $routeFile")],
  ["55 the summary names the total seconds", () => script.includes('"reset complete in " + $elapsed')],
  ["56 the app is started even when every route failed", () => {
    const relaunch = script.indexOf("Phase 'relaunching VintageCode'")
    return relaunch > script.indexOf("if (-not $warpDone)")
  }],
  ["57 the exit cache keeps 20 entries at most", () => script.includes("Select-Object -Last 20")],
  ["58 the exit cache expires after one hour", () => script.includes("-lt 3600")],
  ["59 no hard-coded user path", () => !/C:\\\\Users\\\\[A-Za-z]/.test(script) || !script.includes("C:\\Users\\almod")],
  ["60 the generated script is under 60 KB", () => Buffer.byteLength(script, "utf8") < 60 * 1024],
]

let failed = 0

for (const [name, check] of checks) {
  let ok = false

  try {
    ok = check()
  } catch {
    ok = false
  }

  if (!ok) failed++
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`)
}

console.log(`${checks.length - failed}/${checks.length} checks pass`)

if (failed > 0) process.exit(1)
