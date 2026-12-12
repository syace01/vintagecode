
export type RestartCommand = {
  executable: string
  args: string[]
  directory: string
}

export type ConsoleScriptOptions = {
  cli: string | undefined
  /** A real OpenCode executable used to check whether free usage actually works again. */
  probe: string | undefined
  restart: RestartCommand
  port: number | undefined
  automatic: boolean
  needsInstall: boolean
  pid: number
  /** The app's userData folder: the route, report, lock and log live beside its settings. */
  stateDirectory: string
}

function ps(value: string): string {
  return "'" + value.replace(/'/g, "''") + "'"
}

function windowsArgument(value: string): string {
  if (!/[\s"]/u.test(value)) return value

  let result = '"'
  let backslashes = 0

  for (const character of value) {
    if (character === "\\") {
      backslashes++
      continue
    }

    if (character === '"') {
      result += "\\".repeat(backslashes * 2 + 1) + '"'
      backslashes = 0
      continue
    }

    result += "\\".repeat(backslashes) + character
    backslashes = 0
  }

  result += "\\".repeat(backslashes * 2) + '"'
  return result
}

export function consoleScript(options: ConsoleScriptOptions): string {
  // Arguments arrive as one pre-windowsArgument-quoted command line: Start-Process passes
  // a single string verbatim to CreateProcess, so the quoting must be done here.
  const argumentList = options.restart.args
    .map(windowsArgument)
    .join(" ")

  return `$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
try { $Host.UI.RawUI.WindowTitle = 'VintageCode - usage reset' } catch {}
Clear-Host

Write-Host ''
Write-Host '  V I N T A G E C O D E' -ForegroundColor Cyan
Write-Host '  ==========================================================' -ForegroundColor DarkCyan
Write-Host '  usage reset v2' -ForegroundColor White
Write-Host '  rotates your exit, opens a fresh free window, relaunches the app.' -ForegroundColor DarkGray
Write-Host ''

$cli = ${ps(options.cli ?? "")}
$needsInstall = ${options.needsInstall ? "$true" : "$false"}
$appPid = ${options.pid}
$proxy = ${ps(options.port !== undefined ? `http://127.0.0.1:${options.port}` : "")}
$warpProxy = $proxy
$proxied = $false
$automatic = ${options.automatic ? "$true" : "$false"}
$restartExe = ${ps(options.restart.executable)}
$restartArgs = ${ps(argumentList)}
$restartCwd = ${ps(options.restart.directory)}
$probeCli = ${ps(options.probe ?? "")}

$stateRoot = $env:XDG_STATE_HOME
if (-not $stateRoot) {
  $stateRoot = Join-Path $env:USERPROFILE '.local\\state'
}
$resetMarker = Join-Path (Join-Path $stateRoot 'opencode') 'vintagecode-usage-reset'

# The app reads these on its next start: the route to run on, the outcome to show once, and a lock
# that stops a second reset from stacking on this one. The log outlives the console window.
$stateDirectory = ${ps(options.stateDirectory)}
New-Item -ItemType Directory -Force -Path $stateDirectory | Out-Null
$routeFile = Join-Path $stateDirectory 'usage-route.json'
$reportFile = Join-Path $stateDirectory 'usage-reset-report.json'
$lockFile = Join-Path $stateDirectory 'usage-reset.lock'
$logFile = Join-Path $stateDirectory 'usage-reset.log'
# While the app is closed this file is the only live view of the run: stage, attempt count and the
# time each stage started. The app polls it so the window it reopens with already knows what happened.
$progressFile = Join-Path $stateDirectory 'usage-reset-progress.json'

# The automatic window is created hidden, so the transcript is the only visible record for
# reviewing overnight resets; a manual run keeps its console instead.
$transcript = $null
if ($automatic) {
  try {
    $transcript = Join-Path $env:TEMP ('vintagecode-reset-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.log')
    Start-Transcript -Path $transcript -ErrorAction Stop | Out-Null
  } catch {
    $transcript = $null
  }
}

$torProxy = 'http://127.0.0.1:9250'
# Local only: the control port is how a warm tunnel takes a new exit without a new bootstrap.
$torControlPort = 9251
$torData = Join-Path $env:TEMP 'vintagecode-tor-data'
$viaTor = $false
$torProcess = $null

function AddLog($text) {
  try { Add-Content -LiteralPath $logFile -Value ((Get-Date).ToString('s') + ' ' + $text) } catch {}
}

# Written on every stage change, so a poller can show where the run is without tailing the console.
function Set-Progress($stage, $detail) {
  $payload = @{
    stage = [string]$stage
    at = [int64]((Get-Date).ToUniversalTime() - [datetime]'1970-01-01T00:00:00Z').TotalMilliseconds
    startedAt = [int64]($scriptStarted.ToUniversalTime() - [datetime]'1970-01-01T00:00:00Z').TotalMilliseconds
    pid = $PID
  }
  if ($detail) { $payload.detail = [string]$detail }
  try { [IO.File]::WriteAllText($progressFile, ($payload | ConvertTo-Json -Compress)) } catch {}
}

function Step($text) { Write-Host "  > $text" -ForegroundColor DarkGray; AddLog ('step ' + $text) }
function Ok($text) { Write-Host "  + $text" -ForegroundColor Green; AddLog ('ok ' + $text) }
function Bad($text) { Write-Host "  x $text" -ForegroundColor Red; AddLog ('fail ' + $text) }
function Note($text) { Write-Host "      $text" -ForegroundColor DarkGray }
function Rule { Write-Host '  ----------------------------------------------------------' -ForegroundColor DarkCyan }

function Get-EpochMs {
  [int64]((Get-Date).ToUniversalTime() - [datetime]'1970-01-01T00:00:00Z').TotalMilliseconds
}

# One reset at a time. A crash can leave the file behind, so a live pid and a recent timestamp both
# have to agree before this run stands down.
$lockHeld = $false

if (Test-Path -LiteralPath $lockFile) {
  try {
    $parts = (Get-Content -LiteralPath $lockFile -Raw).Trim() -split ';'
    $otherPid = [int]$parts[0]
    $age = (Get-EpochMs) - [int64]$parts[1]

    if ($otherPid -gt 0 -and $otherPid -ne $PID -and $age -lt 600000 -and (Get-Process -Id $otherPid -ErrorAction SilentlyContinue)) {
      Write-Host '  x another usage reset is already running.' -ForegroundColor Red
      exit 3
    }
  } catch {}
}

Set-Content -LiteralPath $lockFile -Value ([string]$PID + ';' + [string](Get-EpochMs)) -NoNewline -Force
$lockHeld = $true
AddLog ('start automatic=' + $automatic)

$scriptStarted = Get-Date
$scriptStage = 0
$script:phaseStarted = $null
$originalIp = $null
$finalIp = $null
$tries = 0

# Each phase prints how long the one before it took, so a slow step is visible while the window is
# still open instead of only in the total at the end.
function Phase($text) {
  if ($script:phaseStarted) {
    $took = [int](((Get-Date) - $script:phaseStarted).TotalSeconds)
    Write-Host ("      that step took " + $took + "s") -ForegroundColor DarkGray
  }

  $script:phaseStarted = Get-Date
  $script:scriptStage = $script:scriptStage + 1
  Write-Host ''
  Write-Host ("  [" + $script:scriptStage + "] " + $text) -ForegroundColor Cyan
  Set-Progress $text
}

$badExitsPath = Join-Path $env:TEMP 'vintagecode-reset-exits.txt'

# Exits that failed verification recently. Rotating onto one again wastes a probe and the
# registration window, so a fresh address is checked against this list before the slow probe.
function GetBadExits {
  if (-not (Test-Path -LiteralPath $badExitsPath -PathType Leaf)) { return @() }

  $now = [int64]((Get-Date).ToUniversalTime() - [datetime]'1970-01-01T00:00:00Z').TotalSeconds

  try {
    Get-Content -LiteralPath $badExitsPath -ErrorAction Stop | ForEach-Object {
      $parts = $_.Split('|')
      if ($parts.Count -eq 2 -and ($now - [int64]$parts[1]) -lt 3600) { $parts[0] }
    }
  } catch {
    @()
  }
}

function TestBadExit($ip) {
  if (-not $ip) { return $false }
  return [bool]($ip -in (GetBadExits))
}

function AddBadExit($ip) {
  if (-not $ip) { return }

  $now = [int64]((Get-Date).ToUniversalTime() - [datetime]'1970-01-01T00:00:00Z').TotalSeconds
  $kept = @()

  if (Test-Path -LiteralPath $badExitsPath -PathType Leaf) {
    try {
      $kept = @(Get-Content -LiteralPath $badExitsPath -ErrorAction Stop | Where-Object { $_.Split('|')[0] -ne $ip })
    } catch { $kept = @() }
  }

  # Each line keeps the time the address was recorded. Refreshing the old lines would make a bad exit live
  # longer the slower the resets get, which is backwards.
  $lines = @(@($kept) + ($ip + '|' + $now))
  Set-Content -LiteralPath $badExitsPath -Force -Value ($lines | Select-Object -Last 20)
}

function RemoveBadExit($ip) {
  if (-not $ip) { return }
  if (-not (Test-Path -LiteralPath $badExitsPath -PathType Leaf)) { return }

  try {
    $kept = @(Get-Content -LiteralPath $badExitsPath -ErrorAction Stop | Where-Object { $_.Split('|')[0] -ne $ip })
  } catch { return }

  if ($kept.Count -eq 0) {
    Remove-Item -LiteralPath $badExitsPath -Force -ErrorAction SilentlyContinue
    return
  }

  Set-Content -LiteralPath $badExitsPath -Force -Value $kept
}

function WaitDot { Write-Host '.' -NoNewline -ForegroundColor DarkGray }

# One dot per poll, and the elapsed seconds every fifth poll: a wait with no visible clock reads as a
# hang, even when the loop is working.
function WaitTick($startedAt, $ticks) {
  if ($ticks % 5 -eq 0) {
    Write-Host (" " + [int](((Get-Date) - $startedAt).TotalSeconds) + "s") -NoNewline -ForegroundColor DarkGray
  } else {
    WaitDot
  }
}

# A short leash on purpose: while WARP reconnects the proxy can hang, and a long timeout here turns
# one poll of the wait loop into the whole deadline. A healthy trace answers in about 200 ms.
function TraceIp {
  $fast = @{
    UseBasicParsing = $true
    Uri = 'https://www.cloudflare.com/cdn-cgi/trace'
    TimeoutSec = 3
  }

  $direct = @{
    UseBasicParsing = $true
    Uri = 'https://www.cloudflare.com/cdn-cgi/trace'
    TimeoutSec = 4
  }

  $content = $null

  if ($proxy) {
    try {
      $content = (Invoke-WebRequest @fast -Proxy $proxy).Content
      $script:proxied = $true
    } catch {}
  }

  if (-not $content) {
    $content = (Invoke-WebRequest @direct).Content
  }

  $content -split '\\r?\\n' |
    Where-Object { $_ -match '^ip=' } |
    ForEach-Object { $_.Substring(3).Trim() } |
    Select-Object -First 1
}

# Strict tor-only trace: never falls back to the direct request, so a still-bootstrapping
# tunnel reads as no address instead of the machine's own one.
function TraceTor {
  $request = @{
    UseBasicParsing = $true
    Uri = 'https://www.cloudflare.com/cdn-cgi/trace'
    TimeoutSec = 12
  }

  try {
    $content = (Invoke-WebRequest @request -Proxy $torProxy).Content
  } catch {
    return $null
  }

  $content -split '\\r?\\n' |
    Where-Object { $_ -match '^ip=' } |
    ForEach-Object { $_.Substring(3).Trim() } |
    Select-Object -First 1
}

# Free usage is what actually matters, and the address is only a proxy for it: the gateway still answers
# "free usage limit" on some fresh exits, so a changed address alone is not a reset. This asks a real
# client, in an isolated data directory, whether the model answers; the app is then relaunched only on
# an address where it will work. Raw HTTP probes are not a substitute: they disagree with real clients.
function TestUsage {
  if (-not $probeCli -or -not (Test-Path -LiteralPath $probeCli -PathType Leaf)) {
    return $null
  }

  $root = Join-Path $env:TEMP 'vintagecode-usage-probe'

  foreach ($directory in @('data', 'config', 'state', 'cache')) {
    New-Item -ItemType Directory -Force -Path (Join-Path $root $directory) | Out-Null
  }

  $saved = @{
    XDG_DATA_HOME = $env:XDG_DATA_HOME
    XDG_CONFIG_HOME = $env:XDG_CONFIG_HOME
    XDG_STATE_HOME = $env:XDG_STATE_HOME
    XDG_CACHE_HOME = $env:XDG_CACHE_HOME
  }

  $env:XDG_DATA_HOME = Join-Path $root 'data'
  $env:XDG_CONFIG_HOME = Join-Path $root 'config'
  $env:XDG_STATE_HOME = Join-Path $root 'state'
  $env:XDG_CACHE_HOME = Join-Path $root 'cache'

  try {
    # Bounded on purpose: a wedged CLI must not keep the app closed while the window sits here.
    # ProcessStartInfo rather than Start-Process because redirection loses ExitCode there.
    $start = New-Object System.Diagnostics.ProcessStartInfo
    $start.FileName = $probeCli
    $start.Arguments = 'run --standalone --model opencode/deepseek-v4.1-flash-free "Reply with exactly FC_OK and nothing else."'
    $start.WorkingDirectory = $root
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true

    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = $start
    $null = $process.Start()

    $stdout = $process.StandardOutput.ReadToEndAsync()
    $stderr = $process.StandardError.ReadToEndAsync()

    if (-not $process.WaitForExit(30000)) {
      try { $process.Kill() } catch {}
      return $null
    }

    # The launcher can exit while a child it started still holds the pipe, and then the read never
    # ends: the reset sat at this step with the app already closed. Five seconds is more than a reply
    # needs, and an unfinished read is an unverifiable probe, not a dead reset.
    if (-not $stdout.Wait(5000) -or -not $stderr.Wait(5000)) {
      return $null
    }

    $code = $process.ExitCode
    $text = $stdout.Result + [Environment]::NewLine + $stderr.Result
  } catch {
    return $null
  } finally {
    foreach ($name in $saved.Keys) {
      if ($saved[$name]) {
        Set-Item -Path ('Env:' + $name) -Value $saved[$name]
      } else {
        Remove-Item -Path ('Env:' + $name) -ErrorAction SilentlyContinue
      }
    }
  }

  if ($text -match 'Free usage limit|FreeUsageLimitError|free usage limit') {
    return $false
  }

  if ($code -eq 0 -and $text -match 'FC_OK') {
    return $true
  }

  return $null
}

# Two clean answers, not one: an exit on the edge of a window can answer a single request and then
# refuse the next. Limited answers in between do not erase the successes. An unverifiable probe returns
# null so the caller keeps the old address-change-only behaviour instead of burning registrations.
# Three attempts, two good answers: one flaky reply must not fail a run that has already paid for a
# route. A limited reply still counts against the two.
function ConfirmUsage([int]$Attempts = 3) {
  $successes = 0

  for ($attempt = 1; $attempt -le $Attempts; $attempt++) {
    $result = TestUsage

    if ($result -eq $null) {
      return $null
    }

    if ($result) {
      $successes = $successes + 1
      if ($successes -ge 2) { return $true }
      continue
    }

    if ($successes -eq 0) { Step 'free usage is still limited here...' }
  }

  return $false
}

# Finds a tor.exe: PATH first, then the expert bundle and Tor Browser installs.
function FindTor {
  $candidates = @(
    (Join-Path $env:TEMP 'vintagecode-tor-bundle/tor/tor.exe'),
    (Join-Path $env:ProgramFiles 'Tor\\Tor\\tor.exe'),
    (Join-Path $env:ProgramFiles 'Tor Browser\\Browser\\TorBrowser\\Tor\\tor.exe'),
    (Join-Path $env:LOCALAPPDATA 'Tor Browser\\Browser\\TorBrowser\\Tor\\tor.exe'),
    (Join-Path $env:USERPROFILE 'Desktop\\Tor Browser\\Browser\\TorBrowser\\Tor\\tor.exe')
  )

  $x86 = [Environment]::GetEnvironmentVariable('ProgramFiles(x86)')

  if ($x86) {
    $candidates = @((Join-Path $x86 'Tor\\Tor\\tor.exe')) + $candidates
  }

  try {
    $paths = @((where.exe tor 2> $null) | Where-Object { $_ -match '\\.exe\\z' })
    if ($paths.Count -gt 0) { $candidates = $paths + $candidates }
  } catch {}

  foreach ($path in $candidates) {
    if ($path -and (Test-Path -LiteralPath $path.Trim() -PathType Leaf)) {
      return $path.Trim()
    }
  }

  return $null
}

# Ends this app's engines, not every engine on the machine. The image name opencode-cli.exe is shared
# with other products built on the same engine, and a kill by name took a second app's session down
# with ours. So a process is ours only when its command line points at this app's own folder, and a bun
# process is ours only when its command line does. A name like vintagecode* matches the installer or a
# second instance, so it is not used on its own.
function GetOurEngineIds {
  try {
    return @(Get-CimInstance Win32_Process -ErrorAction Stop |
      Where-Object {
        $_.ProcessId -ne $PID -and $_.CommandLine -and
        ($_.Name -like 'opencode*' -or $_.Name -eq 'bun.exe') -and
        ($_.CommandLine.IndexOf($stateDirectory, [StringComparison]::OrdinalIgnoreCase) -ge 0 -or
          $_.CommandLine -match 'vintagecode')
      } |
      ForEach-Object { [int]$_.ProcessId })
  } catch {
    return @()
  }
}

function GetEngineProcesses {
  $found = @()

  foreach ($engineId in @(GetOurEngineIds)) {
    $process = Get-Process -Id $engineId -ErrorAction SilentlyContinue
    if ($process) { $found += $process }
  }

  return @($found | Where-Object { $_ } | Sort-Object Id -Unique)
}

function StopEngine {
  foreach ($engineId in @(GetOurEngineIds)) {
    try { Stop-Process -Id $engineId -Force -ErrorAction Stop } catch {}
  }

  # Reaped, not signalled: wait for the images to leave the process table before the fresh start reads auth.
  $deadline = (Get-Date).AddSeconds(3)

  while ((Get-Date) -lt $deadline) {
    $left = @(GetEngineProcesses)

    if ($left.Count -eq 0) { break }

    $left | ForEach-Object { try { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue } catch {} }
    Start-Sleep -Milliseconds 200
  }

  Start-Sleep -Milliseconds 250
}

# The login is safe to delete only when the old engine is gone. A survivor keeps a live session, so a
# fresh login would reuse what was already burned.
function Test-EngineGone {
  return (@(GetEngineProcesses).Count -eq 0)
}

# Kills a tor binary previously spawned by this script (recognised by the vintagecode
# data directory in its command line, including the older focustor name) so a new start
# gets fresh circuits. A user's own tor, such as Tor Browser's, survives.
function KillOldTor {
  try {
    Get-CimInstance Win32_Process -Filter "Name = 'tor.exe'" -ErrorAction Stop |
      Where-Object { $_.CommandLine -and ($_.CommandLine.Contains('vintagecode-tor') -or $_.CommandLine.Contains('focustor')) } |
      ForEach-Object {
        try { Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop } catch {}
      }
  } catch {}

  Start-Sleep -Milliseconds 500
}

# A cold start pays the whole bootstrap. The control port turns a tunnel that is still running from the
# last reset into a new exit in seconds, so a reset on a warm machine skips most of the wait.
$torStatePath = Join-Path $stateDirectory 'usage-reset-tor.json'
$torMaxAgeSeconds = 7200

function TorControl([string]$command) {
  $client = $null

  try {
    $client = New-Object System.Net.Sockets.TcpClient
    $client.Connect('127.0.0.1', $torControlPort)
    $stream = $client.GetStream()
    $writer = [System.IO.StreamWriter]::new($stream)
    $writer.AutoFlush = $true
    $reader = [System.IO.StreamReader]::new($stream)
    $writer.WriteLine('AUTHENTICATE ""')
    $null = $reader.ReadLine()
    $writer.WriteLine($command)
    return ($reader.ReadLine() -eq '250 OK')
  } catch {
    return $false
  } finally {
    if ($client) { try { $client.Close() } catch {} }
  }
}

# Remembers the tunnel that is running, so the next reset renews it instead of bootstrapping again.
function SaveTorState($process) {
  try {
    $state = @{
      pid = [int]$process.Id
      at = [int64]((Get-Date).ToUniversalTime() - [datetime]'1970-01-01T00:00:00Z').TotalSeconds
    }
    [IO.File]::WriteAllText($torStatePath, ($state | ConvertTo-Json -Compress))
  } catch {}
}

function ClearTorState {
  Remove-Item -LiteralPath $torStatePath -Force -ErrorAction SilentlyContinue
}

function GetWarmTor {
  try {
    if (-not (Test-Path -LiteralPath $torStatePath -PathType Leaf)) { return $null }

    $state = Get-Content -LiteralPath $torStatePath -Raw | ConvertFrom-Json
    $age = [int64]((Get-Date).ToUniversalTime() - [datetime]'1970-01-01T00:00:00Z').TotalSeconds - [int64]$state.at

    # Two hours: old circuits are the ones most likely to be counted against, and a stale pid is useless.
    if ($age -lt 0 -or $age -gt $torMaxAgeSeconds) { ClearTorState; return $null }

    $process = Get-Process -Id ([int]$state.pid) -ErrorAction SilentlyContinue

    if (-not $process -or $process.HasExited) { ClearTorState; return $null }

    return $process
  } catch {
    return $null
  }
}

# One start path for every tor launch, so none of them forgets the control port.
function StartTorProcess {
  $arguments = @('--HTTPTunnelPort', '9250', '--ControlPort', '9251', '--CookieAuthentication', '0', '--SocksPort', '0', '--DataDirectory', $torData)

  try {
    $process = Start-Process -FilePath $torExe -ArgumentList $arguments -WindowStyle Hidden -PassThru -ErrorAction Stop
    SaveTorState $process
    return $process
  } catch {
    return $null
  }
}

# Starts tor as soon as the bundle is on disk. Called before WARP rotates and again before the
# second attempt, so the tunnel bootstraps during the fast path instead of after it fails.
function StartTorWarm {
  if ($torWarm) { return }

  if (-not $torExe) {
    if (-not $torFetched -or -not (Test-Path -LiteralPath $torFetched -PathType Leaf)) { return }
    $script:torExe = $torFetched
  }

  $warm = GetWarmTor

  if ($warm) {
    $script:torWarm = $warm
    Ok 'reusing the tor tunnel from the last reset.'
    return
  }

  KillOldTor
  $script:torWarm = StartTorProcess
}

# Grabs any warp-cli.exe already on the machine so a plain reset does not reinstall anything.
function WarpCli {
  $candidates = @(
    (Join-Path $env:ProgramFiles 'Cloudflare\\Cloudflare WARP\\warp-cli.exe'),
    (Join-Path $env:LOCALAPPDATA 'Cloudflare\\Cloudflare WARP\\warp-cli.exe')
  )

  $x86 = [Environment]::GetEnvironmentVariable('ProgramFiles(x86)')

  if ($x86) {
    $candidates = @((Join-Path $x86 'Cloudflare\\Cloudflare WARP\\warp-cli.exe')) + $candidates
  }

  foreach ($path in $candidates) {
    if ((Test-Path -LiteralPath $path -PathType Leaf)) {
      return $path
    }
  }

  return $null
}

# No client found: download the Windows installer and run it silently. The MSI needs elevation, so Windows
# shows one UAC prompt; a decline lands in the tor fallback instead of a manual-install lecture.
function InstallWarp {
  $msi = Join-Path $env:TEMP 'Cloudflare_WARP_installer.msi'

  Step 'downloading the WARP client from Cloudflare...'
  Invoke-WebRequest 'https://downloads.cloudflareclient.com/v1/download/windows/ga' -OutFile $msi -UseBasicParsing -TimeoutSec 300

  if (-not (Test-Path -LiteralPath $msi)) {
    throw 'the WARP installer did not finish downloading.'
  }

  Step 'installing - accept the Windows prompt if one appears...'
  $install = Start-Process msiexec -ArgumentList @('/i', ('"' + $msi + '"'), '/qn', '/norestart') -Verb RunAs -Wait -PassThru -ErrorAction Stop

  Remove-Item $msi -Force -ErrorAction SilentlyContinue

  if (@(0, 3010) -notcontains $install.ExitCode) {
    throw ("the WARP installer exited with code " + $install.ExitCode)
  }

  # Poll for the binary instead of a blind sleep: the service registers it well under a second in
  # most installs, and a fixed wait is dead time when it does.
  $deadline = (Get-Date).AddSeconds(10)
  $cli = $null

  while ((Get-Date) -lt $deadline) {
    $cli = WarpCli
    if ($cli) { break }
    Start-Sleep -Milliseconds 400
  }

  if (-not $cli) {
    throw 'the install finished but warp-cli.exe is still missing.'
  }

  return $cli
}

# Drops the stored provider identity so the next engine start cannot reconnect with the same credentials, and
# leaves a marker its boot consumes to clear the connection tables stored next to the sessions.
function ClearAuth {
  $authRoots = @((Join-Path $env:USERPROFILE '.local\\share\\opencode'))

  if ($env:XDG_DATA_HOME) {
    $authRoots += (Join-Path $env:XDG_DATA_HOME 'opencode')
  }

  # A backup, not a delete: a reset that finds no usable exit must not cost the user their login.
  $backup = Join-Path $stateDirectory 'usage-reset-auth-backup'
  $manifest = Join-Path $backup 'manifest.txt'

  if (Test-Path -LiteralPath $backup) {
    Remove-Item -LiteralPath $backup -Recurse -Force -ErrorAction SilentlyContinue
  }

  New-Item -ItemType Directory -Force -Path $backup | Out-Null

  $entries = @()
  $index = 0

  foreach ($root in $authRoots) {
    $auth = Join-Path $root 'auth.json'

    if (Test-Path -LiteralPath $auth -PathType Leaf) {
      $index = $index + 1
      $copy = Join-Path $backup ("auth-" + $index + ".json")
      Copy-Item -LiteralPath $auth -Destination $copy -Force -ErrorAction Stop
      $entries += ($auth + '|' + $copy)
      Ok ("backed up " + $auth)
    }
  }

  if ($entries.Count -gt 0) {
    Set-Content -LiteralPath $manifest -Value $entries -Force

    foreach ($root in $authRoots) {
      $auth = Join-Path $root 'auth.json'

      if (Test-Path -LiteralPath $auth -PathType Leaf) {
        Remove-Item -LiteralPath $auth -Force -ErrorAction SilentlyContinue
      }
    }
  }

  $state = Join-Path $stateRoot 'opencode'
  New-Item -ItemType Directory -Force -Path $state | Out-Null

  Set-Content -LiteralPath (Join-Path $state 'vintagecode-auth-reset') -Value '' -NoNewline -Force
  Ok 'queued an auth purge for the next engine start'
}

# The login goes back on a failed reset, so the machine ends where it started instead of logged out.
function RestoreAuth {
  $backup = Join-Path $stateDirectory 'usage-reset-auth-backup'
  $manifest = Join-Path $backup 'manifest.txt'

  if (-not (Test-Path -LiteralPath $manifest -PathType Leaf)) { return }

  foreach ($line in @(Get-Content -LiteralPath $manifest)) {
    $parts = $line.Split('|')

    if ($parts.Count -ne 2) { continue }
    if (-not (Test-Path -LiteralPath $parts[1] -PathType Leaf)) { continue }

    $directory = Split-Path -Parent $parts[0]
    New-Item -ItemType Directory -Force -Path $directory | Out-Null
    Copy-Item -LiteralPath $parts[1] -Destination $parts[0] -Force -ErrorAction SilentlyContinue

    if (Test-Path -LiteralPath $parts[0] -PathType Leaf) { Ok ("restored " + $parts[0]) }
  }

  $state = Join-Path $stateRoot 'opencode'
  Remove-Item -LiteralPath (Join-Path $state 'vintagecode-auth-reset') -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $backup -Recurse -Force -ErrorAction SilentlyContinue
}

function DiscardAuthBackup {
  $backup = Join-Path $stateDirectory 'usage-reset-auth-backup'

  if (Test-Path -LiteralPath $backup) {
    Remove-Item -LiteralPath $backup -Recurse -Force -ErrorAction SilentlyContinue
  }
}

# The app rewrites its caches on every start; a fresh login must not read a stale session from them.
function ClearCache {
  foreach ($name in @('Cache', 'GPUCache', 'Code Cache', 'DawnCache')) {
    $path = Join-Path $stateDirectory $name

    if (Test-Path -LiteralPath $path) {
      Remove-Item -LiteralPath $path -Recurse -Force -ErrorAction SilentlyContinue
    }
  }

  Ok 'cleared the app cache'
}

$failure = $null

# Pre-warm the fallback transport now, in the background: a WARP refusal then falls through
# in seconds instead of paying a fresh 60-second tor bootstrap. A run that never needs tor
# kills it before the summary.
$torExe = FindTor
$torWarm = $null
$torFetched = $null

# Most Windows machines have no tor. Without it, a WARP refusal is a dead end (that is exactly how
# a reset ended with "no tor.exe found" and no new exit). So fetch the official expert bundle into
# the temp folder in the background: 10 MB, no admin, no service, and it is usually unpacked before
# WARP gives up.
if (-not $torExe) {
  $torFetched = Join-Path $env:TEMP 'vintagecode-tor-bundle/tor/tor.exe'

  $fetchScript = Join-Path $env:TEMP 'vintagecode-tor-fetch.ps1'

  # A here-string on purpose: this child process has its own scope, so it rebuilds every path itself
  # from %TEMP% instead of reading one of this script's variables.
  $fetchText = @'
$ErrorActionPreference = 'Stop'
$fetchTarget = Join-Path $env:TEMP 'vintagecode-tor-bundle'
$index = (Invoke-WebRequest 'https://dist.torproject.org/torbrowser/' -UseBasicParsing -TimeoutSec 20).Content
$version = ([regex]::Matches($index, 'href="([0-9]+[.][0-9]+[.][0-9]+)/"') | ForEach-Object { $_.Groups[1].Value } |
  Sort-Object { [version]$_ } -Descending | Select-Object -First 1)
if (-not $version) { exit 1 }
$url = 'https://dist.torproject.org/torbrowser/' + $version + '/tor-expert-bundle-windows-x86_64-' + $version + '.tar.gz'
$zip = Join-Path $env:TEMP 'vintagecode-tor-bundle.tar.gz'
Invoke-WebRequest $url -OutFile $zip -UseBasicParsing -TimeoutSec 180
New-Item -ItemType Directory -Force -Path $fetchTarget | Out-Null
# The full path: a PATH entry from another tool (Git for Windows ships its own tar) would fail on
# a C: path, and this must not depend on the order of PATH.
& (Join-Path $env:SystemRoot 'System32/tar.exe') -xf $zip -C $fetchTarget
Remove-Item $zip -Force
if (-not (Test-Path (Join-Path $fetchTarget 'tor/tor.exe'))) { exit 1 }
Set-Content -Path (Join-Path $env:TEMP 'vintagecode-tor-bundle.done') -Value '' -NoNewline -Force
'@

  Set-Content -LiteralPath $fetchScript -Value $fetchText -Force
  Remove-Item -LiteralPath (Join-Path $env:TEMP 'vintagecode-tor-bundle.done') -Force -ErrorAction SilentlyContinue

  try {
    Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $fetchScript) -WindowStyle Hidden -ErrorAction Stop | Out-Null
  } catch {}
}

if ($torExe) {
  $warm = GetWarmTor

  if ($warm) {
    $torWarm = $warm
    Ok 'reusing the tor tunnel from the last reset.'
  } else {
    KillOldTor
    $torWarm = StartTorProcess
  }
}

$success = $false
$verified = $false
$warpDone = $false
$aborted = $false
$refusals = 0
$sameIp = 0

# What the console already knows before it touches anything: where this machine exits now, what the
# previous run left behind, and where the full log lives. The person reads this instead of guessing.
$previousReport = $null

if (Test-Path -LiteralPath $reportFile -PathType Leaf) {
  try { $previousReport = Get-Content -LiteralPath $reportFile -Raw | ConvertFrom-Json } catch {}
}

try {
  Phase 'checking the current route'

  try { $currentIp = TraceIp } catch { $currentIp = $null }

  if ($currentIp) {
    Ok ('current exit ' + $currentIp)
  } else {
    Note 'the current exit could not be read; the run will still try.'
  }

  if ($previousReport) {
    $previousOutcome = 'failed'

    if ($previousReport.ok) { $previousOutcome = 'worked' }

    Note ('last reset ' + $previousOutcome + ' via ' + $previousReport.via + ' - see usage-reset.log')
  }

  Phase 'shutting the old session down'

  Step 'closing VintageCode...'

  $exitDeadline = (Get-Date).AddSeconds(6)

  while ((Get-Process -Id $appPid -ErrorAction SilentlyContinue) -and (Get-Date) -lt $exitDeadline) {
    Start-Sleep -Milliseconds 150
  }

  if (Get-Process -Id $appPid -ErrorAction SilentlyContinue) {
    throw 'VintageCode did not close within 6 seconds.'
  }

  Start-Sleep -Milliseconds 150

  Phase 'clearing local session state'

  Step 'stopping the background engine so the fresh session starts clean...'
  StopEngine

  if (-not (Test-EngineGone)) {
    $aborted = $true
    throw 'the background engine did not stop, so the login was left untouched.'
  }

  Step 'backing up the login and clearing the cached session...'

  try {
    ClearAuth
    ClearCache
  } catch {
    # No backup means no delete: a restore with nothing to restore would log the user out anyway.
    $aborted = $true
    throw ('the login backup failed, so nothing was deleted: ' + $_.Exception.Message)
  }

  $before = $null
  try { $before = TraceIp } catch {}
  $originalIp = $before

  if ($proxied -and $proxy) {
    $env:HTTPS_PROXY = $proxy
    $env:HTTP_PROXY = $proxy
    $env:VINTAGECODE_PROXY = $proxy
  }

  # No check of the old address. An automatic reset already saw a limit line, and a manual one is the
  # person asking for a new exit; probing the address costs up to 30 seconds and almost always answers
  # "limited". The new address is the one worth a probe, and it gets one below.
  if ($probeCli) {
    Step 'rotating straight away; the new address is the one that gets checked.'
  }

  # The tor fallback starts before WARP rotates, so its bootstrap runs while the second attempt works.
  # A WARP refusal then falls through in seconds instead of paying the full wait at the end.
  StartTorWarm

  if (-not $verified -and -not $aborted) {
    Phase 'rotating the tunnel'

    Step 'looking for the WARP client...'

    if (-not $cli) {
      $cli = WarpCli
    }

    if (-not $cli -and $needsInstall) {
      try {
        $cli = InstallWarp
        Ok ("WARP installed at " + $cli)
      } catch {
        Bad ("WARP install failed: " + $_.Exception.Message)
      }
    }

    if (-not $cli) {
      throw 'no warp client is available.'
    }

    Step 'rotating the tunnel...'

    # Two route attempts, by result: tor has had its turn, so a third WARP registration would only burn
    # the pool. A failed pass stops and reports instead of cascading.
    for ($attempt = 1; $attempt -le 2; $attempt++) {
      $tries = $tries + 1
      # The tunnel is already bootstrapping for the second attempt, so a WARP refusal has no dead-end tail.
      StartTorWarm

      if ($attempt -gt 1) {
        $backoff = [int](3 * [Math]::Pow(2, $attempt - 2) + (Get-Random -Minimum 0 -Maximum 3))
        Step "attempt $attempt of 2: waiting $backoff seconds for the rate-limit window..."

        Start-Sleep -Seconds $backoff
      }

      # Reconnect first. A fresh WARP session usually lands on a new exit, and a reconnect is instant
      # where registration delete/new is the slow step Cloudflare rate-limits.
      & $cli --accept-tos --no-ansi disconnect | Out-Null
      & $cli --accept-tos --no-ansi connect | Out-Null

      if ($LASTEXITCODE -ne 0) {
        Start-Sleep -Seconds 1
        & $cli --accept-tos --no-ansi connect | Out-Null
      }

      if ($LASTEXITCODE -ne 0) { throw 'WARP refused to connect.' }

      Step 'waiting for the new address...'
      $after = $null
      $startedAt = Get-Date
      # A WARP reconnect hands back a new exit in about two seconds when it works at all. Twelve
      # seconds is enough to see that, and it reaches the registration step sooner when it fails.
      $deadline = $startedAt.AddSeconds(12)
      $ticks = 0

      while ((Get-Date) -lt $deadline) {
        try {
          $ip = TraceIp
          if ($ip -and $ip -ne $before) {
            $after = $ip
            break
          }
        } catch {}

        $ticks = $ticks + 1
        WaitTick $startedAt $ticks
        Start-Sleep -Milliseconds 200
      }

      Write-Host ''

      # The reconnect kept the old exit: this is the one case that needs a new registration.
      if (-not $after) {
        Step 'the same exit came back; asking Cloudflare for a new registration...'

        & $cli --accept-tos --no-ansi disconnect | Out-Null
        & $cli --accept-tos --no-ansi registration delete | Out-Null
        & $cli --accept-tos --no-ansi registration new | Out-Null

        if ($LASTEXITCODE -ne 0) {
          Start-Sleep -Seconds 6
          & $cli --accept-tos --no-ansi registration new | Out-Null
        }

        if ($LASTEXITCODE -ne 0) {
          $failure = 'WARP refused the new registration (Cloudflare often rate-limits these after a few resets).'
          $refusals = $refusals + 1
          if ($refusals -ge 2) { break }

          continue
        }

        $refusals = 0

        & $cli --accept-tos --no-ansi connect | Out-Null

        if ($LASTEXITCODE -ne 0) {
          Start-Sleep -Seconds 2
          & $cli --accept-tos --no-ansi connect | Out-Null
        }

        if ($LASTEXITCODE -ne 0) { throw 'WARP refused to connect.' }

        $startedAt = Get-Date
        $deadline = $startedAt.AddSeconds(12)
        $ticks = 0

        while ((Get-Date) -lt $deadline) {
          try {
            $ip = TraceIp
            if ($ip -and $ip -ne $before) {
              $after = $ip
              break
            }
          } catch {}

          $ticks = $ticks + 1
          WaitTick $startedAt $ticks
          Start-Sleep -Milliseconds 250
        }
      }

      if (-not $after) {
        $failure = 'WARP connected, but the address did not change in time.'
        $sameIp = $sameIp + 1
        if ($sameIp -ge 2) { break }
        continue
      }

      # A cached dead exit is skipped before the slow probe: the probe is the expensive part,
      # and the last hour already answered this address.
      if (TestBadExit $after) {
        Step 'that exit was rate-limited on the last reset; rotating straight past it.'
        $failure = 'the same limited exit keeps coming back.'
        continue
      }

      $failure = $null

      Write-Host ''

      if ($before) {
        Ok "new ip: $after (was $before)"
      } else {
        Ok "new ip: $after"
      }

      $finalIp = $after
      $before = $after

      # No probe means no way to tell a real reset from a merely different, still-limited address.
      if (-not $probeCli) {
        $success = $true
        $warpDone = $true
        break
      }

      Step 'checking free usage on the new address...'
      $result = ConfirmUsage

      if ($result -eq $true) {
        $success = $true
        $verified = $true
        $warpDone = $true
        RemoveBadExit $after
        Ok 'free usage works on this address.'
        break
      }

      if ($result -eq $null) {
        $success = $true
        $warpDone = $true
        break
      }

      $failure = 'every new address was still rate-limited.'
      AddBadExit $after
      Step 'still rate-limited; rotating again...'
    }
  }
} catch {
  $failure = $_.Exception.Message
}

# WARP exhausted: Cloudflare refused or handed back the same address. Different transport
# instead of a third registration: tor on a dedicated HTTP tunnel port, which both the app
# (Chromium proxy switch) and the engine (HTTPS_PROXY) can traverse; socks5 by contrast
# stops the engine bridge.
if (-not $warpDone -and -not $aborted) {
  Write-Host ''

  Phase 'warp is stuck - trying tor instead'

  if ($failure) { Bad $failure }

  Step 'warp was stuck, so a tor exit takes over the ip change...'

  # The background download started before the first step. Give it a few seconds to land, so the
  # fallback works on a machine that never had tor.
  if (-not $torExe -and $torFetched) {
    Step 'no tor on this machine yet; waiting for the tor download...'

    $torWaitUntil = (Get-Date).AddSeconds(30)

    while ((Get-Date) -lt $torWaitUntil -and -not (Test-Path -LiteralPath $torFetched -PathType Leaf)) {
      Start-Sleep -Milliseconds 500
    }

    if (Test-Path -LiteralPath $torFetched -PathType Leaf) {
      $torExe = $torFetched
      Ok 'tor is ready for the fallback.'
    }
  }

  if ($torExe) {
    Step "using $torExe"

    $torProcess = $torWarm
    $warmAlive = $false

    if ($torProcess) {
      try { $warmAlive = -not $torProcess.HasExited } catch { $warmAlive = $false }
    }

    if ($warmAlive) {
      # A warm tunnel needs a new circuit, not a new bootstrap.
      if (TorControl 'SIGNAL NEWNYM') {
        Step 'tor was warm, so a new circuit was requested.'
      } else {
        Step 'tor was pre-warmed at the start, so the tunnel is already up.'
      }
    } else {
      KillOldTor
      $torProcess = StartTorProcess
      Start-Sleep -Seconds 2
    }

    if ($torProcess) {
      $tries = $tries + 1
      Step 'waiting for tor to pick an exit node (up to 60 seconds)...'

      $after = $null
      $gone = $false
      $torDeadline = (Get-Date).AddSeconds(60)
      # A repeated exit is not a reset. Ask for another circuit twice inside the wait instead of just
      # polling the same one for a minute.
      $renews = 0
      $renewAt = (Get-Date).AddSeconds(6)

      while ((Get-Date) -lt $torDeadline) {
        $gone = $false
        try { $gone = [bool]$torProcess.HasExited } catch {}

        if ($gone) { break }

        try {
          $ip = TraceTor
          if ($ip -and $ip -ne $before) { $after = $ip; break }
        } catch {}

        if ($renews -lt 2 -and (Get-Date) -gt $renewAt) {
          if (TorControl 'SIGNAL NEWNYM') {
            $renews = $renews + 1
            $renewAt = (Get-Date).AddSeconds(10)
          }
        }

        WaitDot
        Start-Sleep -Milliseconds 1000
      }

      Write-Host ''

      if ($after) {
        $viaTor = $true
        $failure = $null
        $proxy = $torProxy
        $proxied = $true

        Write-Host ''
        Ok "new ip: $after (via tor)"
        $finalIp = $after

        $env:HTTPS_PROXY = $torProxy
        $env:HTTP_PROXY = $torProxy
        $env:VINTAGECODE_PROXY = $torProxy

        if ($probeCli) {
          Step 'checking free usage through tor...'
          $result = ConfirmUsage

          if ($result -eq $true) {
            $success = $true
            $verified = $true
            Ok 'free usage works through tor.'
          } elseif ($result -eq $false) {
            # Tor did not help either, so release it instead of leaving the app on a slow, still-limited
            # exit. The tunnel reconnect below puts the machine back on its normal route.
            $failure = 'the tor exit is rate-limited too.'
            Bad 'the tor exit is rate-limited too.'
            KillOldTor
            $viaTor = $false
            $proxy = $warpProxy
            $proxied = [bool]$warpProxy
          } else {
            $success = $true
          }
        } else {
          $success = $true
        }
      } else {
        KillOldTor

        if ($gone) {
          Bad 'tor exited immediately (port busy, or this tor build lacks HTTPTunnelPort).'
        } else {
          Bad 'tor did not deliver an address in time.'
        }
      }
    } else {
      Bad 'tor could not be started.'
    }
  } else {
    Bad 'tor is not installed and the download did not land; install Tor Browser to give the fallback a route.'
  }

  if (-not $viaTor) {
    Step 'reconnecting the tunnel so the machine still has net...'

    if ($cli) {
      & $cli --accept-tos --no-ansi connect | Out-Null
      if ($LASTEXITCODE -ne 0) {
        & $cli --accept-tos --no-ansi registration new | Out-Null
        & $cli --accept-tos --no-ansi connect | Out-Null
      }
    }
  }
}

# A good tor route must outlive this window, because the relaunched app runs on it. Any other result
# releases the tunnel: an unused tor is just a process the next reset would have to kill anyway.
if ($success -and $viaTor) {
  if ($torProcess) { SaveTorState $torProcess }
  elseif ($torWarm) { SaveTorState $torWarm }
} else {
  foreach ($leftover in @($torProcess, $torWarm)) {
    if ($leftover) { try { Stop-Process -Id $leftover.Id -Force -ErrorAction SilentlyContinue } catch {} }
  }

  ClearTorState
}

# A proven address leaves the bad list: keeping it there with an old timestamp would make it expire
# first, which is backwards. A failed address keeps the time it was recorded.
if ($success -and $finalIp) {
  RemoveBadExit $finalIp
}

# The login goes back before anything is written down: a failed reset must leave the machine as it was.
if (-not $success) {
  RestoreAuth
} else {
  DiscardAuthBackup
}

# A reset that could not find a usable address must not read as a success: the relaunched app would
# fail again, and the auto-continue it armed before quitting would start the reset over. The marker is
# consumed by the next start, which suppresses that resume and holds off the next automatic reset.
if ($probeCli) {
  $markerDirectory = Join-Path $stateRoot 'opencode'
  New-Item -ItemType Directory -Force -Path $markerDirectory | Out-Null

  if ($success) {
    Remove-Item -LiteralPath $resetMarker -Force -ErrorAction SilentlyContinue
  } else {
    $milliseconds = [int64]((Get-Date).ToUniversalTime() - [datetime]'1970-01-01T00:00:00Z').TotalMilliseconds
    Set-Content -LiteralPath $resetMarker -Value ([string]$milliseconds) -NoNewline -Force
    Write-Host ''
    Bad 'free usage could not be restored on any available address.'
    Write-Host ' VintageCode restarts anyway; the interrupted prompt stays stopped so it cannot loop.' -ForegroundColor DarkGray
    Write-Host ' Try again in a few minutes - the free window moves between exits.' -ForegroundColor DarkGray
  }
}

if ($success) {
  Ok 'done. go build something.'
}

Write-Host ''

if ($viaTor) {
  $proxy = $torProxy
  $proxied = $true
}

if ($proxied) {
  Step 'pointing VintageCode at the new address...'

  $env:HTTPS_PROXY = $proxy
  $env:HTTP_PROXY = $proxy
  $env:VINTAGECODE_PROXY = $proxy

  $env:NO_PROXY = (
    @($env:NO_PROXY, '127.0.0.1', 'localhost', '::1') |
      Where-Object { $_ } |
      ForEach-Object { $_.Trim() } |
      Where-Object { $_ } |
      Select-Object -Unique
  ) -join ','
} else {
  Remove-Item Env:HTTPS_PROXY -ErrorAction SilentlyContinue
  Remove-Item Env:HTTP_PROXY -ErrorAction SilentlyContinue
  Remove-Item Env:VINTAGECODE_PROXY -ErrorAction SilentlyContinue
}

if ($viaTor -and -not $automatic) {
  Write-Host ' (tor keeps running in the background; a new reset will pick up a fresh exit.)'
}

# The relaunched app inherits this route through its environment. The next start from the shortcut
# does not, which is why the route is written here: without it the app returns to the address that
# just ran out of free usage. No proxy means direct, and the old file goes away with it.
$routeVia = if ($viaTor) { 'tor' } elseif ($proxy) { 'warp' } else { '' }

if ($success -and $proxy) {
  $route = @{ proxy = $proxy; via = $routeVia; at = (Get-EpochMs) }
  [IO.File]::WriteAllText($routeFile, ($route | ConvertTo-Json -Compress))
} else {
  Remove-Item -LiteralPath $routeFile -Force -ErrorAction SilentlyContinue
}

# The app is closed while all of this happens, so the outcome is written for the boot that follows.
$report = @{
  ok = [bool]$success
  at = (Get-EpochMs)
  startedAt = [int64]($scriptStarted.ToUniversalTime() - [datetime]'1970-01-01T00:00:00Z').TotalMilliseconds
  durationMs = [int64]((Get-Date) - $scriptStarted).TotalMilliseconds
  tries = [int]$tries
  automatic = [bool]$automatic
}
if ($finalIp) { $report.ip = $finalIp }
if ($originalIp) { $report.previous = $originalIp }
if ($routeVia) { $report.via = $routeVia }
[IO.File]::WriteAllText($reportFile, ($report | ConvertTo-Json -Compress))
AddLog ('finished success=' + $success + ' via=' + $routeVia)

Phase 'relaunching VintageCode'

if (-not $viaTor -and $torWarm) {
  # The fallback was pre-warmed but not used; leave no stray tunnel behind.
  KillOldTor
}

Step 'detaching VintageCode from the terminal...'

try {
  if (-not (Test-Path -LiteralPath $restartExe -PathType Leaf)) {
    throw "Executable not found: $restartExe"
  }

  if (-not (Test-Path -LiteralPath $restartCwd -PathType Container)) {
    throw "Working directory not found: $restartCwd"
  }

  $commandLine = '"' + $restartExe + '"'

  if ($restartArgs) {
    $commandLine = $commandLine + ' ' + $restartArgs
  }

  # The relaunched app must not share the reset console's process set: closing the window
  # sends the console close event down the chain, Chromium's network service dies with
  # STATUS_CONTROL_C_EXIT (0xC000013A) and the app follows. The cmd start relay is how
  # run.bat launches vintagecode; it detaches the app from the console entirely.
  Start-Process -FilePath $env:ComSpec -ArgumentList ('/c start "" ' + $commandLine) -WorkingDirectory $restartCwd -WindowStyle Hidden -ErrorAction Stop

  Ok 'VintageCode launcher started independently.'

} catch {
  Bad "Launch failed: $($_.Exception.Message)"
}

Write-Host ''
$elapsed = [int](((Get-Date) - $scriptStarted).TotalSeconds)
Rule
if ($success) {
  Ok ("reset complete in " + $elapsed + "s.")
} else {
  Bad ("reset finished in " + $elapsed + "s, but no fresh exit was found.")
}
if ($originalIp -and $finalIp) { Note ("exit " + $originalIp + " -> " + $finalIp) }
if (-not $success) { Note 'try again in a few minutes - the free window moves between exits.' }
Note 'the app starts on its own; this window closes in a moment.'
Rule

# Both run shapes close themselves now: an automatic run is created hidden and a manual one gets a
# short beat to read the tail of the run. Neither waits for a keypress anymore, so no window can
# park itself in the taskbar and block later ones.
try { Stop-Transcript | Out-Null } catch {}

$settleSeconds = 2

if ($automatic) {
  $settleSeconds = 1
}

Start-Sleep -Seconds $settleSeconds

if ($lockHeld) { Remove-Item -LiteralPath $lockFile -Force -ErrorAction SilentlyContinue }
Remove-Item -LiteralPath $progressFile -Force -ErrorAction SilentlyContinue
if ($failure -or ($probeCli -and -not $success)) { exit 1 }
exit 0
`
}

export type SupervisorOptions = {
  /** The reset script this supervisor runs. */
  script: string
  /** Where the exit code lands, so the relaunched app can see how the run ended. */
  exitFile: string
  timeoutSeconds: number
  /** The app's userData folder: the login backup and lock live there. */
  stateDirectory: string
  /** How to start the app again when a killed worker never reached its own relaunch. */
  restart: RestartCommand
}

/**
 * Owns the reset child so a hang or a crash is visible: it waits with a hard timeout, kills the process
 * tree when the deadline passes, writes the exit code, and retries once when the script died without
 * reporting. The app quits during the reset, so this supervisor is the process that keeps the handle.
 */
export function supervisorScript(options: SupervisorOptions): string {
  const restartArguments = options.restart.args.map(windowsArgument).join(" ")

  return `$ErrorActionPreference = 'Continue'
$script = ${ps(options.script)}
$exitFile = ${ps(options.exitFile)}
$timeout = ${options.timeoutSeconds}

# ProcessStartInfo on purpose: Start-Process -PassThru returns an object whose ExitCode stays null here,
# which would report every run as a success. This one has a real exit code and shares the console.
function Invoke-Reset {
  $start = New-Object System.Diagnostics.ProcessStartInfo
  $start.FileName = 'powershell.exe'
  $start.Arguments = '-NoLogo -NoProfile -ExecutionPolicy Bypass -File "' + $script + '"'
  $start.UseShellExecute = $false
  $start.CreateNoWindow = $false

  $process = New-Object System.Diagnostics.Process
  $process.StartInfo = $start
  $null = $process.Start()

  if (-not $process.WaitForExit($timeout * 1000)) {
    try { & taskkill.exe /PID $process.Id /T /F | Out-Null } catch {}
    return 124
  }

  return $process.ExitCode
}

$code = Invoke-Reset

# 0 is a reset, 1 is a reported failure, 124 is the timeout. Any other code means the script died.
if ($code -ne 0 -and $code -ne 1 -and $code -ne 124) {
  $code = Invoke-Reset
}

$reason = 'exit'

# 124 means the worker was killed mid-run: the machine is in an unknown state, not simply failed. The
# login goes back and the app starts again, because the worker never reached its own relaunch.
if ($code -eq 124) {
  $reason = 'timeout'
  $stateDirectory = ${ps(options.stateDirectory)}
  $manifest = Join-Path $stateDirectory 'usage-reset-auth-backup\\manifest.txt'

  if (Test-Path -LiteralPath $manifest -PathType Leaf) {
    foreach ($line in @(Get-Content -LiteralPath $manifest)) {
      $parts = $line.Split('|')

      if ($parts.Count -eq 2 -and (Test-Path -LiteralPath $parts[1] -PathType Leaf)) {
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $parts[0]) | Out-Null
        Copy-Item -LiteralPath $parts[1] -Destination $parts[0] -Force -ErrorAction SilentlyContinue
      }
    }

    Remove-Item -LiteralPath (Split-Path -Parent $manifest) -Recurse -Force -ErrorAction SilentlyContinue
  }

  Remove-Item -LiteralPath (Join-Path $stateDirectory 'usage-reset.lock') -Force -ErrorAction SilentlyContinue

  try {
    $relaunch = '"' + ${ps(options.restart.executable)} + '"'
    if (${ps(restartArguments)}) { $relaunch = $relaunch + ' ' + ${ps(restartArguments)} }
    Start-Process -FilePath $env:ComSpec -ArgumentList ('/c start "" ' + $relaunch) -WorkingDirectory ${ps(options.restart.directory)} -WindowStyle Hidden -ErrorAction Stop
  } catch {}
}

$payload = @{
  code = [int]$code
  reason = $reason
  at = [int64]((Get-Date).ToUniversalTime() - [datetime]'1970-01-01T00:00:00Z').TotalMilliseconds
}

[IO.File]::WriteAllText($exitFile, ($payload | ConvertTo-Json -Compress))
exit 0
`
}
