# focuscode auto-resume — after a usage reset is proven, send "continue" to every
# session whose history ends on a free/go limit failure. runs hidden, forever.
#
# reset proof: the reset kills the local engine, so the service goes unreachable
# and comes back on a new pid in service.json. nothing is resumed until one of
# those two signals lands, which keeps it from hammering a still-limited address.

param(
  [int]$PollSeconds = 5,
  [int]$GraceSeconds = 60,
  [int]$MaxAgeMinutes = 45,
  [int]$MaxAttemptsPerHour = 3
)

$ErrorActionPreference = 'Continue'

$StateDir = Join-Path $env:LOCALAPPDATA 'FocusCode'
if (-not (Test-Path -LiteralPath $StateDir)) { New-Item -ItemType Directory -Path $StateDir -Force | Out-Null }

$LogPath = Join-Path $StateDir 'auto-resume.log'
$StatePath = Join-Path $StateDir 'auto-resume.state.json'

function Note([string]$message) {
  try {
    if ((Test-Path -LiteralPath $LogPath) -and (Get-Item -LiteralPath $LogPath).Length -gt 2097152) {
      Remove-Item -LiteralPath $LogPath -Force -ErrorAction SilentlyContinue
    }
    Add-Content -LiteralPath $LogPath -Value ((Get-Date).ToString('s') + ' ' + $message)
  } catch {}
}

# one supervisor per session; a second launch exits instead of double-posting
$mutex = New-Object System.Threading.Mutex($false, 'FocusCodeAutoResume')
$owned = $false
try { $owned = $mutex.WaitOne(0, $false) } catch { $owned = $false }
if (-not $owned) { exit 0 }

$limitKinds = @('provider.free-limit', 'provider.go-limit')

function Get-ServiceInfo {
  $path = Join-Path $env:USERPROFILE '.local\state\opencode\service.json'
  if (-not (Test-Path -LiteralPath $path)) { return $null }
  try { return (Get-Content -LiteralPath $path -Raw | ConvertFrom-Json) } catch { return $null }
}

function Invoke-Api {
  param($Service, [string]$Method, [string]$Path, $Body)

  $pair = 'opencode:' + $Service.password
  $auth = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
  $uri = $Service.url.TrimEnd('/') + $Path
  $headers = @{ Authorization = 'Basic ' + $auth }

  if ($null -ne $Body) {
    $json = $Body | ConvertTo-Json -Compress -Depth 6
    return Invoke-RestMethod -Method $Method -Uri $uri -Headers $headers -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($json)) -TimeoutSec 20
  }

  return Invoke-RestMethod -Method $Method -Uri $uri -Headers $headers -TimeoutSec 20
}

function Read-State {
  $fresh = @{ enginePid = 0; sessions = @{} }
  if (-not (Test-Path -LiteralPath $StatePath)) { return $fresh }
  try {
    $raw = Get-Content -LiteralPath $StatePath -Raw | ConvertFrom-Json
    if ($null -ne $raw.enginePid) { $fresh.enginePid = [int]$raw.enginePid }
    if ($null -ne $raw.sessions) {
      foreach ($property in $raw.sessions.PSObject.Properties) {
        $fresh.sessions[$property.Name] = $property.Value
      }
    }
  } catch {}
  return $fresh
}

# BOM-less UTF-8: the app's JSON reader is plain JSON.parse and chokes on a BOM
function Write-State($map) {
  try {
    $json = $map | ConvertTo-Json -Depth 8
    [IO.File]::WriteAllText($StatePath, $json, (New-Object System.Text.UTF8Encoding($false)))
  } catch {}
}

# the app reads its settings once per boot and rewrites the whole file on change,
# so a key dropped while it runs is lost. this repairs it only while it is closed.
function Repair-AutoResetKey {
  $running = @(Get-Process -Name 'FocusCode' -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path -notmatch 'focuscode-cli-main' })
  if ($running.Count -gt 0) { return }

  foreach ($dir in @('ai.focuscode.desktop', 'ai.focuscode.desktop.dev', 'ai.focuscode.desktop.beta')) {
    $file = Join-Path (Join-Path $env:APPDATA $dir) 'opencode.settings'
    if (-not (Test-Path -LiteralPath $file)) { continue }

    try { $data = Get-Content -LiteralPath $file -Raw | ConvertFrom-Json } catch { continue }
    if ($data.usageAutoReset -eq $true) { continue }

    if (-not (Test-Path -LiteralPath ($file + '.bak'))) {
      Copy-Item -LiteralPath $file -Destination ($file + '.bak') -Force -ErrorAction SilentlyContinue
    }

    $data | Add-Member -NotePropertyName usageAutoReset -NotePropertyValue $true -Force
    try {
      $json = $data | ConvertTo-Json -Depth 8
      [IO.File]::WriteAllText($file, $json, (New-Object System.Text.UTF8Encoding($false)))
      Note ('enabled usageAutoReset in ' + $file)
    } catch {
      Note ('could not write ' + $file + ': ' + $_.Exception.Message)
    }
  }
}

# newest message wins. a limit failure only counts when nothing came after it —
# a user retype, a resume, or new assistant work all mean this turn moved on.
function Get-LimitFailure($messages) {
  $list = @($messages)
  if ($list.Count -eq 0) { return $null }

  $head = $list[0]
  if ($null -eq $head) { return $null }
  if ($head.type -ne 'idle' -and $head.type -ne 'assistant') { return $null }
  if ($null -eq $head.error) { return $null }
  if ($limitKinds -notcontains [string]$head.error.type) { return $null }

  return $head
}

Note 'supervisor started'

$state = Read-State
$sawDown = $false
$lastRepair = [datetime]::MinValue

while ($true) {
  try {
    if (((Get-Date) - $lastRepair).TotalSeconds -ge 60) {
      Repair-AutoResetKey
      $lastRepair = Get-Date
    }

    $service = Get-ServiceInfo
    if (-not $service -or -not $service.url -or -not $service.password) {
      Start-Sleep -Seconds $PollSeconds
      continue
    }

    $pidNow = 0
    try { $pidNow = [int]$service.pid } catch {}

    if ($pidNow -gt 0 -and [int]$state.enginePid -gt 0 -and [int]$state.enginePid -ne $pidNow) {
      Note ('engine restarted (' + [string]$state.enginePid + ' -> ' + [string]$pidNow + ')')
      $sawDown = $true
    }
    if ($pidNow -gt 0 -and [int]$state.enginePid -ne $pidNow) {
      $state.enginePid = $pidNow
      Write-State $state
    }

    try {
      $sessions = Invoke-Api -Service $service -Method 'GET' -Path '/api/session'
      $active = Invoke-Api -Service $service -Method 'GET' -Path '/api/session/active'
    } catch {
      if (-not $sawDown) { Note 'engine unreachable (reset in progress)' }
      $sawDown = $true
      Start-Sleep -Seconds $PollSeconds
      continue
    }

    # nothing to do until a reset is proven — no polling of stuck sessions while
    # the address is still limited, or every pass would spawn a doomed retry
    if (-not $sawDown) {
      Start-Sleep -Seconds $PollSeconds
      continue
    }

    Note 'engine is up after a reset; checking for stuck sessions'

    $running = @{}
    if ($active -and $active.data) {
      foreach ($property in $active.data.PSObject.Properties) { $running[$property.Name] = $true }
    }

    $now = [int64]((Get-Date).ToUniversalTime() - [datetime]'1970-01-01T00:00:00Z').TotalMilliseconds
    $resumed = 0

    foreach ($session in @($sessions.data)) {
      $id = [string]$session.id
      if (-not $id) { continue }
      if ($running.ContainsKey($id)) { continue }

      $updated = 0
      if ($session.time -and $session.time.updated) { $updated = [int64]$session.time.updated }
      if ($updated -le 0) { continue }
      if (($now - $updated) -gt ($MaxAgeMinutes * 60000)) { continue }

      try {
        $messages = Invoke-Api -Service $service -Method 'GET' -Path ('/api/session/' + $id + '/message')
      } catch {
        continue
      }

      $failure = Get-LimitFailure $messages.data
      if (-not $failure) { continue }

      $failureId = [string]$failure.id
      $created = 0
      if ($failure.time -and $failure.time.created) { $created = [int64]$failure.time.created }
      if ($created -gt 0 -and (($now - $created) -lt ($GraceSeconds * 1000))) { continue }

      $entry = $state.sessions[$id]
      if ($null -eq $entry) { $entry = [pscustomobject]@{ failure = ''; count = 0; last = 0; stamps = @() } }

      # this exact failure already got its continue; the turn moved on
      if ([string]$entry.failure -eq $failureId -and [int64]$entry.count -gt 0) { continue }

      $stamps = @()
      if ($entry.stamps) { $stamps = @($entry.stamps | Where-Object { ($now - [int64]$_) -lt 3600000 }) }
      if ($stamps.Count -ge $MaxAttemptsPerHour) {
        Note ('skipping ' + $id + ' — ' + [string]$stamps.Count + ' attempts in the last hour')
        continue
      }

      try {
        Invoke-Api -Service $service -Method 'POST' -Path ('/api/session/' + $id + '/prompt') -Body @{
          text   = 'continue'
          resume = $true
        } | Out-Null

        $stamps += $now
        $state.sessions[$id] = [pscustomobject]@{
          failure = $failureId
          count   = [int]$entry.count + 1
          last    = $now
          stamps  = $stamps
        }
        $resumed++

        $title = [string]$session.title
        if (-not $title) { $title = $id }
        Note ('resumed ' + $title + ' (' + $id + ') after ' + [string]$failure.error.type)
      } catch {
        Note ('resume failed for ' + $id + ': ' + $_.Exception.Message)
      }
    }

    if ($resumed -gt 0) { Note ('resume pass done: ' + [string]$resumed + ' session(s)') }
    Write-State $state
    $sawDown = $false
  } catch {
    Note ('loop error: ' + $_.Exception.Message)
  }

  Start-Sleep -Seconds $PollSeconds
}
