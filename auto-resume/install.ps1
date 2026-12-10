# focuscode auto-resume installer
#
# 1. copies the supervisor + restart helper into %LOCALAPPDATA%\FocusCode
# 2. turns on the app's own usageAutoReset key (same code path the Reset usage
#    button runs — the rotation script is the app's, not ours)
# 3. stops the old cli watcher and the stale old engine
# 4. registers a hidden logon task for the supervisor and starts it now
# 5. schedules a delayed app restart so the running instance picks up the key
#
# re-run any time; every step is idempotent.

param(
  [int]$RestartDelaySeconds = 120,
  [switch]$NoRestart,
  [string]$AppExe = ''
)

$ErrorActionPreference = 'Stop'

$SourceDir = $PSScriptRoot
$StateDir = Join-Path $env:LOCALAPPDATA 'FocusCode'
if (-not (Test-Path -LiteralPath $StateDir)) { New-Item -ItemType Directory -Path $StateDir -Force | Out-Null }

function Write-JsonFile([string]$path, $data) {
  $json = $data | ConvertTo-Json -Depth 8
  [IO.File]::WriteAllText($path, $json, (New-Object System.Text.UTF8Encoding($false)))
}

function Enable-AutoReset {
  $changed = @()
  foreach ($dir in @('ai.focuscode.desktop', 'ai.focuscode.desktop.dev', 'ai.focuscode.desktop.beta')) {
    $file = Join-Path (Join-Path $env:APPDATA $dir) 'opencode.settings'
    if (-not (Test-Path -LiteralPath $file)) { continue }

    try { $data = Get-Content -LiteralPath $file -Raw | ConvertFrom-Json } catch { continue }
    if ($data.usageAutoReset -eq $true) { continue }

    if (-not (Test-Path -LiteralPath ($file + '.bak'))) {
      Copy-Item -LiteralPath $file -Destination ($file + '.bak') -Force
    }

    $data | Add-Member -NotePropertyName usageAutoReset -NotePropertyValue $true -Force
    Write-JsonFile $file $data
    $changed += $file
  }
  return $changed
}

# --- 1. scripts -----------------------------------------------------------------

$supervisorSource = Join-Path $SourceDir 'supervisor.ps1'
$restartSource = Join-Path $SourceDir 'restart-app.ps1'
if (-not (Test-Path -LiteralPath $supervisorSource)) { throw "missing $supervisorSource" }
if (-not (Test-Path -LiteralPath $restartSource)) { throw "missing $restartSource" }

foreach ($script in @($supervisorSource, $restartSource)) {
  $null = [ScriptBlock]::Create((Get-Content -LiteralPath $script -Raw))
}

$supervisorTarget = Join-Path $StateDir 'auto-resume.ps1'
$restartTarget = Join-Path $StateDir 'restart-app.ps1'
Copy-Item -LiteralPath $supervisorSource -Destination $supervisorTarget -Force
Copy-Item -LiteralPath $restartSource -Destination $restartTarget -Force

# --- 2. settings key -------------------------------------------------------------

$changedSettings = Enable-AutoReset

# --- 3. old watcher + stale engine ----------------------------------------------

$killed = @()

Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -and $_.CommandLine -match 'watch\.ps1' -and $_.CommandLine -match 'focuscode-cli-main' } |
  ForEach-Object {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    $killed += ('watcher ' + [string]$_.ProcessId)
  }

Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
  Where-Object { $_.Name -eq 'focuscode.exe' -and $_.ExecutablePath -and $_.ExecutablePath -match 'focuscode-cli-main' } |
  ForEach-Object {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    $killed += ('old engine ' + [string]$_.ProcessId)
  }

# --- 4. scheduled task -----------------------------------------------------------

$taskName = 'FocusCodeAutoResume'
$userId = "$env:USERDOMAIN\$env:USERNAME"
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoLogo -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}"' -f $supervisorTarget)
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $userId
$principal = New-ScheduledTaskPrincipal -UserId $userId -LogonType Interactive -RunLevel Limited

try {
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -Hidden
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
} catch {
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
}

# --- 5. start the supervisor now -------------------------------------------------

$already = @(Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -and $_.CommandLine -match 'auto-resume\.ps1' }).Count

if ($already -eq 0) {
  Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList ('-NoLogo -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}"' -f $supervisorTarget)
}

# --- 6. delayed app restart ------------------------------------------------------

$restarted = $false
if (-not $NoRestart) {
  if (-not $AppExe) {
    $paths = @(Get-Process -Name 'FocusCode' -ErrorAction SilentlyContinue |
      Where-Object { $_.Path -and $_.Path -notmatch 'focuscode-cli-main' } |
      Select-Object -ExpandProperty Path -Unique)
    if ($paths.Count -gt 0) { $AppExe = $paths[0] }
  }

  if ($AppExe -and (Test-Path -LiteralPath $AppExe)) {
    Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList ('-NoLogo -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}" -DelaySeconds {1} -AppExe "{2}"' -f $restartTarget, $RestartDelaySeconds, $AppExe)
    $restarted = $true
  }
}

# --- summary ---------------------------------------------------------------------

"supervisor: $supervisorTarget"
"task: $taskName"
"settings key written: " + $(if ($changedSettings.Count -gt 0) { $changedSettings -join ', ' } else { 'already on' })
"stopped: " + $(if ($killed.Count -gt 0) { $killed -join ', ' } else { 'nothing stale' })
"app restart: " + $(if ($restarted) { "$AppExe in ${RestartDelaySeconds}s" } else { 'skipped' })
