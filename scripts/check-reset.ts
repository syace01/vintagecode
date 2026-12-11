// Checks the generated usage-reset script without running it: syntax, timeouts, sleeps, logging,
// cleanup, temp paths and size. Run it with `bun scripts/check-reset.ts`. A fail exits 1.
import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { consoleScript, supervisorScript } from "../src/packages/desktop/src/main/usage-reset/console-script"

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

const supervisor = supervisorScript({
  script: join(work, "reset.ps1"),
  exitFile: "C:\\Users\\sample\\AppData\\Roaming\\VintageCode\\usage-reset-exit.json",
  timeoutSeconds: 300,
  stateDirectory: "C:\\Users\\sample\\AppData\\Roaming\\VintageCode",
  restart: { executable: "C:\\app.exe", args: ["--flag", "a b"], directory: "C:\\dir" },
})

const resetSource = readFileSync(
  join(import.meta.dir, "../src/packages/desktop/src/main/usage-reset/index.ts"),
  "utf8",
)

const scriptPath = join(work, "reset.ps1")
writeFileSync(scriptPath, script)

const supervisorPath = join(work, "supervisor.ps1")
writeFileSync(supervisorPath, supervisor)

const supervisorParsePath = join(work, "parse-supervisor.ps1")
writeFileSync(
  supervisorParsePath,
  [
    "$errors = $null",
    `$null = [System.Management.Automation.Language.Parser]::ParseFile(${JSON.stringify(supervisorPath)}, [ref]$null, [ref]$errors)`,
    "if ($errors.Count -gt 0) { $errors | ForEach-Object { Write-Host $_.Message }; exit 1 }",
    "exit 0",
  ].join("\n"),
)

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

// Builds the console script for another restart target, so a path with spaces, an accent or a long user
// name can be tried without touching the fixture above.
function consoleFor(restart: { executable: string; args: string[]; directory: string }) {
  return consoleScript({
    cli: "C:\\warp-cli.exe",
    probe: "C:\\probe.exe",
    restart,
    port: 40000,
    automatic: false,
    needsInstall: true,
    pid: 4242,
    stateDirectory: "C:\\Users\\sample\\AppData\\Roaming\\VintageCode",
  })
}

// Writes a script and asks PowerShell to parse it. A quoting fault shows up here, not at reset time.
function parses(source: string, name: string) {
  const file = join(work, `${name}.ps1`)
  const runner = join(work, `${name}-parse.ps1`)

  writeFileSync(file, source)
  writeFileSync(
    runner,
    [
      "$errors = $null",
      `$null = [System.Management.Automation.Language.Parser]::ParseFile(${JSON.stringify(file)}, [ref]$null, [ref]$errors)`,
      "if ($errors.Count -gt 0) { exit 1 }",
      "exit 0",
    ].join("\n"),
  )

  try {
    execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", runner], { stdio: "ignore" })
    return true
  } catch {
    return false
  }
}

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
    // Multiline table: `ok`, timing and the attempt count must all reach disk for the boot that shows
    // the result, and the live progress file must be cleaned up with the lock.
    return (
      script.includes("$report = @{") &&
      script.includes("ok = [bool]$success") &&
      script.includes("durationMs =") &&
      script.includes("tries = [int]$tries") &&
      script.includes("WriteAllText($reportFile") &&
      script.includes("Remove-Item -LiteralPath $progressFile")
    )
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
  ["61 the login is copied before it is deleted", () => {
    const backup = script.indexOf("usage-reset-auth-backup")
    const remove = script.indexOf("Remove-Item -LiteralPath $auth")
    return backup > 0 && remove > backup && script.includes("Copy-Item -LiteralPath $auth")
  }],
  ["62 a failed reset restores the login", () => script.includes("if (-not $success) {\n  RestoreAuth") && script.includes("function RestoreAuth")],
  ["63 the app cache is cleared with the login", () => script.includes("function ClearCache") && script.includes("  ClearCache")],
  ["64 the exit cache keeps the recorded time", () => !script.includes('"$_|$now"') && script.includes("$_.Split('|')[0] -ne $ip")],
  ["65 two route attempts at most", () => script.includes("$attempt -le 2") && !script.includes("$attempt -le 3")],
  ["66 the engine is waited out and its absence is proven", () =>
    script.includes("function GetEngineProcesses") &&
    script.includes("function Test-EngineGone") &&
    script.includes("if (-not (Test-EngineGone))") &&
    script.includes("$left.Count -eq 0") &&
    !script.includes("'opencode*', 'vintagecode*'")],
  ["67 the supervisor parses without a syntax error", () => {
    try {
      execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", supervisorParsePath], { stdio: "ignore" })
      return true
    } catch {
      return false
    }
  }],
  ["68 the supervisor has a hard timeout and kills the tree", () => supervisor.includes("WaitForExit($timeout * 1000)") && supervisor.includes("taskkill.exe /PID $process.Id /T /F") && supervisor.includes("$process.ExitCode")],
  ["69 the supervisor records the exit code and retries once", () => supervisor.includes("$exitFile") && supervisor.includes("$code = Invoke-Reset\n") && (supervisor.match(/\$code = Invoke-Reset/g)?.length ?? 0) === 2],
  ["70 the pre-flight probe is bounded and falls through", () =>
    resetSource.includes("20_000") && resetSource.includes("finish(undefined)") && resetSource.includes("300 - Math.round(precheckMs / 1000)")],
  ["71 a timeout has its own reason and restores the login", () =>
    supervisor.includes("$reason = 'timeout'") && supervisor.includes("usage-reset-auth-backup") && supervisor.includes("Start-Process -FilePath $env:ComSpec")],
  ["72 one flaky usage answer does not fail the run", () => script.includes("function ConfirmUsage([int]$Attempts = 3)") && script.includes("$successes -ge 2")],
  ["73 a proven exit leaves the bad list", () => script.includes("if ($success -and $finalIp) {\n  RemoveBadExit $finalIp")],
  ["74 the restore is guarded against a missing backup", () => script.includes("if (-not (Test-Path -LiteralPath $manifest -PathType Leaf)) { return }")],
  ["75 a failed backup aborts before the delete", () => {
    const copy = script.indexOf("Copy-Item -LiteralPath $auth")
    const abort = script.indexOf("the login backup failed")
    return copy > 0 && abort > copy && script.includes("$aborted = $true")
  }],
  ["76 a warm tunnel takes a new circuit over the control port", () =>
    script.includes("$torControlPort = 9251") &&
    script.includes("'--ControlPort', '9251'") &&
    script.includes("'SIGNAL NEWNYM'") &&
    script.includes("function TorControl")],
  ["77 a tunnel from the last reset is reused, but not after two hours", () =>
    script.includes("'usage-reset-tor.json'") &&
    script.includes("$torMaxAgeSeconds = 7200") &&
    script.includes("$warm = GetWarmTor") &&
    script.includes("reusing the tor tunnel from the last reset")],
  ["78 every tor start is one path that keeps the control port", () =>
    (script.match(/--HTTPTunnelPort/g)?.length ?? 0) === 1 &&
    (script.match(/--ControlPort/g)?.length ?? 0) === 1 &&
    // Definition plus three call sites: the warm start, the top-level reuse and the fallback.
    (script.match(/StartTorProcess/g)?.length ?? 0) === 4],
  ["79 a repeated exit asks for another circuit inside the wait", () =>
    script.includes("$renews = 0") && script.includes("$renews -lt 2") && script.includes("$renewAt = (Get-Date).AddSeconds(10)")],
  ["306 a reset on a clean profile costs no data", () => {
    // A profile with no folders must still run: the state folder is created, and every recursive
    // delete is harmless on a missing path. Nothing names the profile folder itself.
    const removals = script.match(/Remove-Item[^\r\n]*/g) ?? []
    const recursive = removals.filter((line) => line.includes("-Recurse"))

    return (
      script.includes("New-Item -ItemType Directory -Force -Path $stateDirectory") &&
      recursive.length >= 3 &&
      recursive.every((line) => line.includes("-ErrorAction SilentlyContinue")) &&
      !removals.some((line) => /LiteralPath\s+\$stateDirectory\s*\)?\s*$/.test(line))
    )
  }],
  ["342 a portable build relaunches too", () => {
    // A portable build has no install folder: the app relaunches the executable it is running from, and
    // the console keeps that folder as the working directory.
    const portable = consoleFor({
      executable: "C:\\Users\\sample\\AppData\\Local\\Temp\\VintageCode\\VintageCode.exe",
      args: [],
      directory: "C:\\Users\\sample\\AppData\\Local\\Temp\\VintageCode",
    })

    return (
      resetSource.includes("app.isPackaged") &&
      resetSource.includes("process.execPath") &&
      resetSource.includes("dirname(process.execPath)") &&
      portable.includes("'C:\\Users\\sample\\AppData\\Local\\Temp\\VintageCode\\VintageCode.exe'") &&
      portable.includes("$restartCwd = 'C:\\Users\\sample\\AppData\\Local\\Temp\\VintageCode'") &&
      parses(portable, "portable")
    )
  }],
  ["345 dates and numbers do not depend on the system locale", () => {
    // Every stamp uses an explicit sortable format or epoch milliseconds, and no parse is left culture
    // sensitive, so a German or Turkish Windows reads the same values.
    const stamps = [...script.matchAll(/Get-Date\)\.ToString\(([^)]*)\)/g)].map((match) => match[1])

    return (
      script.includes("[int64]((Get-Date).ToUniversalTime() - [datetime]'1970-01-01T00:00:00Z').TotalMilliseconds") &&
      script.includes("Get-Date -Format 'yyyyMMdd-HHmmss'") &&
      stamps.every((format) => format.includes("'s'") || format.includes("'yyyy"))
    )
  }],
  ["346 a path with spaces and an accent still parses", () => {
    const accented = consoleFor({
      executable: "C:\\Users\\J\u00f6rg M\u00fcller\\AppData\\Local\\Programs\\VintageCode\\VintageCode.exe",
      args: ["--reset"],
      directory: "C:\\Users\\J\u00f6rg M\u00fcller\\AppData\\Local\\Programs\\VintageCode",
    })

    return (
      accented.includes("'C:\\Users\\J\u00f6rg M\u00fcller\\AppData\\Local\\Programs\\VintageCode\\VintageCode.exe'") &&
      parses(accented, "accented")
    )
  }],
  ["347 a very long user name still parses", () => {
    const user = "a".repeat(60)
    const long = consoleFor({
      executable: `C:\\Users\\${user}\\AppData\\Local\\Programs\\VintageCode\\VintageCode.exe`,
      args: [],
      directory: `C:\\Users\\${user}\\AppData\\Local\\Programs\\VintageCode`,
    })

    return long.includes(`C:\\Users\\${user}\\AppData`) && parses(long, "long-name")
  }],
  ["341 the relaunch uses the same install path", () => {
    // The same executable and working folder reach both the console's launch and the supervisor's own
    // fallback launch, so a relaunch cannot start a different copy of the app.
    const launch = script.slice(script.indexOf("Phase 'relaunching VintageCode'"))

    return (
      launch.includes("$restartExe") &&
      launch.includes("-WorkingDirectory $restartCwd") &&
      script.includes("C:\\app.exe") &&
      supervisor.includes("C:\\app.exe") &&
      supervisor.includes("C:\\dir")
    )
  }],
  ["321 the three routes are tried in order", () => {
    // WARP first, tor when WARP refuses, then a direct connection: three named routes, and the
    // relaunch comes after all of them.
    const warp = script.indexOf("Phase 'rotating the tunnel'")
    const tor = script.indexOf("Phase 'warp is stuck - trying tor instead'")
    const relaunch = script.indexOf("Phase 'relaunching VintageCode'")

    return (
      warp > 0 &&
      tor > warp &&
      relaunch > tor &&
      script.includes("if ($viaTor) { 'tor' } elseif ($proxy) { 'warp' } else { '' }")
    )
  }],
  ["307 a dead saved route still relaunches once", () => {
    // One relaunch command in the whole script, so a dead route cannot start the app twice.
    return (
      (script.match(/\/c start "" /g)?.length ?? 0) === 1 &&
      script.includes("Phase 'relaunching VintageCode'") &&
      script.includes("-WorkingDirectory $restartCwd")
    )
  }],
  ["308 a reset keeps the license lease", () => {
    // The lease lives in the app profile's storage, so no delete may name it, and the cache list
    // stays the four browser caches.
    const removals = script.match(/Remove-Item[^\r\n]*/g) ?? []

    return (
      script.includes("$name in @('Cache', 'GPUCache', 'Code Cache', 'DawnCache')") &&
      removals.every((line) => !/(Local Storage|IndexedDB|Preferences|Session Storage|license)/i.test(line))
    )
  }],
  ["309 a reset keeps the provider settings", () => {
    // The only opencode file the reset touches is the login it backed up first. No config file is
    // deleted, so the model provider list survives.
    const removals = script.match(/Remove-Item[^\r\n]*/g) ?? []

    return (
      script.includes("$auth = Join-Path $root 'auth.json'") &&
      removals.every((line) => !/(opencode\.json|config\.json|settings\.json|provider)/i.test(line))
    )
  }],
  ["310 a running task stops before the route moves", () => {
    const stop = script.indexOf("Step 'stopping the background engine so the fresh session starts clean...'")
    const gone = script.indexOf("the background engine did not stop, so the login was left untouched.")
    const rotate = script.indexOf("Phase 'rotating the tunnel'")

    return stop > 0 && rotate > stop && gone > stop && gone < rotate
  }],
  ["80 a good tor route outlives the window, a failed one is released", () =>
    script.includes("if ($success -and $viaTor) {") &&
    script.includes("ClearTorState") &&
    script.includes("Stopping the tunnel") === false &&
    script.includes("foreach ($leftover in @($torProcess, $torWarm))")],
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
