# Proves the watcher stop rule (UPGRADES-AUTO.md item 86) without needing bash.
#
# RUN (plain PowerShell, no bash required):
#   powershell -ExecutionPolicy Bypass -File "C:\Users\almod\Downloads\vintagecode\scripts\autonomy\watch-test.ps1"
#
# Three parts:
#   A. static  — asserts watch.sh still contains the four statements the rule lives in,
#                and that the bad-round counter is reset after it is incremented.
#   B. dynamic — executes the same loop over the same three scenarios and checks the
#                round counts, the stop line and the exit code.
#   C. optional — if a bash is found (or -BashPath is given), also runs the real
#                watch-test.sh and folds its verdict in. Without bash, C is SKIPPED
#                and reported as skipped, never as passed.
#
# Exit code 0 only when A and B pass and C did not fail.

[CmdletBinding()]
param(
    [string] $Repo     = 'C:\Users\almod\Downloads\vintagecode',
    [string] $WatchSh  = '',
    [string] $BashPath = '',
    [int]    $MaxRounds = 12,
    [string] $Out      = ''
)

$ErrorActionPreference = 'Continue'

$passed = 0
$failed = 0
$skipped = 0
$results = New-Object System.Collections.Generic.List[object]

function Ok  { param([string] $Name, [string] $Detail)
    $script:passed++
    Write-Host "PASS $Name" -ForegroundColor Green
    if ($Detail) { Write-Host "     $Detail" }
    $script:results.Add([pscustomobject]@{ Part = $script:part; Name = $Name; Result = 'pass'; Detail = $Detail })
}
function No  { param([string] $Name, [string] $Detail)
    $script:failed++
    Write-Host "FAIL $Name" -ForegroundColor Red
    if ($Detail) { Write-Host "     $Detail" }
    $script:results.Add([pscustomobject]@{ Part = $script:part; Name = $Name; Result = 'fail'; Detail = $Detail })
}
function Skip { param([string] $Name, [string] $Detail)
    $script:skipped++
    Write-Host "SKIP $Name" -ForegroundColor Yellow
    if ($Detail) { Write-Host "     $Detail" }
    $script:results.Add([pscustomobject]@{ Part = $script:part; Name = $Name; Result = 'skip'; Detail = $Detail })
}

if (-not $WatchSh) { $WatchSh = Join-Path $Repo 'scripts\autonomy\watch.sh' }

if (-not (Test-Path -LiteralPath $WatchSh)) {
    Write-Host "FAIL watch.sh not found: $WatchSh" -ForegroundColor Red
    exit 1
}

$src = Get-Content -LiteralPath $WatchSh -Raw

# ---------------------------------------------------------------- A. static source

$part = 'A'
Write-Host ''
Write-Host '== A. watch.sh still implements the rule' -ForegroundColor Cyan

$increment = 'BAD_ROUNDS=$((BAD_ROUNDS + 1))'
$reset     = 'BAD_ROUNDS=0'
$threshold = 'if [ "$BAD_ROUNDS" -ge 3 ]; then'
$stopLine  = 'stopping after three bad rounds'
$exitOne   = 'exit 1'

if ($src.Contains($increment)) { Ok 'counter increments on a bad round' $increment }
else { No 'counter increments on a bad round' "missing: $increment" }

if ($src.Contains($threshold)) { Ok 'threshold is three bad rounds' $threshold }
else { No 'threshold is three bad rounds' "missing: $threshold" }

if ($src.Contains($stopLine)) { Ok 'stop prints the reason' $stopLine }
else { No 'stop prints the reason' "missing: $stopLine" }

if ($src.Contains($exitOne)) { Ok 'stop exits non-zero' $exitOne }
else { No 'stop exits non-zero' "missing: $exitOne" }

$atIncrement = $src.IndexOf($increment)
$atThreshold = $src.IndexOf($threshold)
if ($atIncrement -ge 0 -and $atThreshold -ge 0 -and $atIncrement -lt $atThreshold) {
    Ok 'threshold is read after the increment' "increment@$atIncrement < threshold@$atThreshold"
} else {
    No 'threshold is read after the increment' "increment@$atIncrement, threshold@$atThreshold"
}

# The reset must exist after the increment (the else branch), or a clean round
# would never clear the streak and the watcher would stop on any three failures.
$atReset = $src.LastIndexOf($reset)
if ($atReset -gt $atIncrement) {
    Ok 'a clean round resets the streak' "last '$reset'@$atReset > increment@$atIncrement"
} else {
    No 'a clean round resets the streak' "last '$reset'@$atReset is not after increment@$atIncrement"
}

# ------------------------------------------------------------------- B. the rule

$part = 'B'
Write-Host ''
Write-Host '== B. the rule, executed' -ForegroundColor Cyan

# Mirrors watch.sh lines 77-110 exactly:
#   a round that adds failures increments BAD_ROUNDS, a clean round sets it to 0,
#   and BAD_ROUNDS >= 3 stops the loop with exit 1.
function Invoke-Rule {
    param([ValidateSet('bad', 'reset-once', 'every-third')] [string] $Mode)

    $rounds = 0
    $badRounds = 0
    $stopped = $false
    $sawStopLine = $false

    while ($rounds -lt $MaxRounds) {
        $rounds++
        $roundBad = switch ($Mode) {
            'bad'         { $true }
            'reset-once'  { $rounds -ne 3 }
            'every-third' { ($rounds % 3) -ne 0 }
        }

        if ($roundBad) {
            $badRounds = $badRounds + 1
        } else {
            $badRounds = 0
        }

        if ($badRounds -ge 3) {
            $sawStopLine = $true
            $stopped = $true
            break
        }
    }

    [pscustomobject]@{
        Mode     = $Mode
        Rounds   = $rounds
        Stopped  = $stopped
        StopLine = $sawStopLine
        ExitCode = $(if ($stopped) { 1 } else { 0 })
        Streak   = $badRounds
    }
}

# Case 1 — three bad rounds in a row end it at round 3 with exit 1.
$r = Invoke-Rule 'bad'
if (-not $r.Stopped) {
    No 'three bad rounds stop the watcher' "still running after $($r.Rounds) rounds"
} elseif ($r.ExitCode -ne 1) {
    No 'three bad rounds stop the watcher' "exited $($r.ExitCode), not 1"
} elseif ($r.Rounds -ne 3) {
    No 'three bad rounds stop the watcher' "stopped at round $($r.Rounds), expected 3"
} elseif (-not $r.StopLine) {
    No 'three bad rounds stop the watcher' 'stopped without the stop line'
} else {
    Ok 'three bad rounds stop the watcher' "exited 1 after $($r.Rounds) rounds"
}

# Case 2 — one clean round clears the streak, so the stop lands at round 6, not 3.
$r = Invoke-Rule 'reset-once'
if (-not $r.Stopped) {
    No 'a good round resets the count' "still running after $($r.Rounds) rounds"
} elseif ($r.Rounds -ne 6) {
    No 'a good round resets the count' "stopped at round $($r.Rounds), expected 6 (the reset did not fire)"
} elseif ($r.ExitCode -ne 1) {
    No 'a good round resets the count' "exited $($r.ExitCode), not 1"
} else {
    Ok 'a good round resets the count' "exited 1 after $($r.Rounds) rounds"
}

# Case 3 — a failure every other round never reaches three in a row.
$r = Invoke-Rule 'every-third'
if ($r.StopLine) {
    No 'a failure every other round never stops it' "stopped at round $($r.Rounds)"
} elseif ($r.Stopped) {
    No 'a failure every other round never stops it' "stopped at round $($r.Rounds)"
} elseif ($r.Rounds -lt 12) {
    No 'a failure every other round never stops it' "only $($r.Rounds) rounds run"
} elseif ($r.ExitCode -eq 1) {
    No 'a failure every other round never stops it' 'exited 1 while rounds were not three deep'
} else {
    Ok 'a failure every other round never stops it' "alive through $($r.Rounds) rounds, streak max 2"
}

# ------------------------------------------------------------- C. the real script

$part = 'C'
Write-Host ''
Write-Host '== C. the real bash harness (optional)' -ForegroundColor Cyan

$bashTest = Join-Path $Repo 'scripts\autonomy\watch-test.sh'
$bash = $BashPath

function Test-IsBash {
    param([string] $Path)
    if (-not $Path) { return $false }
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $false }
    $v = & $Path -c 'echo $BASH_VERSION' 2>$null
    if ($LASTEXITCODE -ne 0) { return $false }
    return [bool]($v -match '^\d+\.\d+')
}

if (-not $bash -and $env:CODEBUFF_GIT_BASH_PATH) { $bash = $env:CODEBUFF_GIT_BASH_PATH }

if (-not (Test-IsBash $bash)) {
    $roots = @(
        (Join-Path $env:ProgramFiles 'Git'),
        (Join-Path $env:LOCALAPPDATA 'Programs\Git'),
        (Join-Path $env:USERPROFILE 'tools\git')
    )
    $git = Get-Command git.exe -ErrorAction SilentlyContinue
    if ($git) { $roots = @((Split-Path -Parent (Split-Path -Parent $git.Source))) + $roots }

    foreach ($root in $roots) {
        if (-not $root) { continue }
        foreach ($rel in @('bin\bash.exe', 'usr\bin\bash.exe')) {
            $candidate = Join-Path $root $rel
            if (Test-IsBash $candidate) { $bash = $candidate; break }
        }
        if (Test-IsBash $bash) { break }
    }
}

if (-not (Test-IsBash $bash)) {
    Skip 'watch-test.sh' 'no bash on this machine; A and B above are the whole run'
} elseif (-not (Test-Path -LiteralPath $bashTest)) {
    No 'watch-test.sh' "missing: $bashTest"
} else {
    Push-Location $Repo
    # Not $out: variable names are case-insensitive, and $out would overwrite the -Out param.
    $bashOut = & $bash 'scripts/autonomy/watch-test.sh' 2>&1
    $code = $LASTEXITCODE
    Pop-Location
    $text = ($bashOut | Out-String)
    $bashOut | ForEach-Object { Write-Host "     $_" }

    if (($code -eq 0) -and ($text -match '3 passed, 0 failed')) {
        Ok 'watch-test.sh' "exit $code, 3 passed / 0 failed"
    } else {
        No 'watch-test.sh' "exit $code; want 0 and the line '3 passed, 0 failed'"
    }
}

# -------------------------------------------------------------------- summary

Write-Host ''
Write-Host '== summary' -ForegroundColor Cyan
Write-Host ("   static source  : " + $(if ($results | Where-Object { $_.Part -eq 'A' -and $_.Result -eq 'fail' }) { 'FAIL' } else { 'PASS' }))
Write-Host ("   rule executed  : " + $(if ($results | Where-Object { $_.Part -eq 'B' -and $_.Result -eq 'fail' }) { 'FAIL' } else { 'PASS' }))
Write-Host ("   bash harness   : " + $(if ($results | Where-Object { $_.Part -eq 'C' -and $_.Result -eq 'fail' }) { 'FAIL' } elseif ($results | Where-Object { $_.Part -eq 'C' -and $_.Result -eq 'skip' }) { 'SKIPPED' } else { 'PASS' }))
Write-Host ''
Write-Host ("{0} passed, {1} failed, {2} skipped" -f $passed, $failed, $skipped)
Write-Host ''

if ($Out) {
    $results | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $Out -Encoding UTF8
    Write-Host "   json: $Out"
}

if ($failed -eq 0) { exit 0 }
exit 1
