# Grades scripts/autonomy/watch-test.ps1 itself: it must pass on the real watch.sh
# and fail, with the right assertion named, on copies of watch.sh whose stop rule
# has been broken. Without this, a port that asserts nothing still prints PASS.
#
# RUN:
#   powershell -ExecutionPolicy Bypass -File "C:\Users\almod\Downloads\vintagecode\scripts\autonomy\watch-test.test.ps1"
#
# Each case copies watch.sh into %TEMP%, applies one mutation, and runs the harness
# against the copy with -WatchSh. The harness never writes; nothing in the repo moves.

[CmdletBinding()]
param(
    [string] $Harness = '',
    [string] $WatchSh = '',
    [string] $Repo    = 'C:\Users\almod\Downloads\vintagecode'
)

$ErrorActionPreference = 'Continue'

if (-not $Harness) { $Harness = Join-Path $PSScriptRoot 'watch-test.ps1' }
if (-not $WatchSh) { $WatchSh = Join-Path $Repo 'scripts\autonomy\watch.sh' }

$Harness = (Resolve-Path -LiteralPath $Harness).Path
$WatchSh = (Resolve-Path -LiteralPath $WatchSh).Path

$hostExe = Join-Path $PSHOME 'powershell.exe'
if (-not (Test-Path -LiteralPath $hostExe)) { $hostExe = Join-Path $PSHOME 'pwsh.exe' }
if (-not (Test-Path -LiteralPath $hostExe)) { $hostExe = 'powershell.exe' }

$source = [System.IO.File]::ReadAllText($WatchSh)

$passed = 0
$failed = 0
$sandbox = Join-Path ([System.IO.Path]::GetTempPath()) ("vc-watch-test-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $sandbox -Force | Out-Null

function Ok { param([string] $Name, [string] $Detail)
    $script:passed++
    Write-Host "PASS $Name" -ForegroundColor Green
    if ($Detail) { Write-Host "     $Detail" }
}
function No { param([string] $Name, [string] $Detail)
    $script:failed++
    Write-Host "FAIL $Name" -ForegroundColor Red
    if ($Detail) { Write-Host "     $Detail" }
}

function Invoke-Harness {
    param([string] $Path)
    $argv = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $Harness,
              '-WatchSh', $Path, '-Repo', $Repo)
    $out = & $hostExe @argv 2>&1
    [pscustomobject]@{ Code = $LASTEXITCODE; Text = (@($out) | Out-String) }
}

# Writes a mutated copy and returns its path.
function New-Mutant {
    param([string] $Name, [scriptblock] $Mutate)
    $path = Join-Path $sandbox "$Name.sh"
    $text = & $Mutate $source
    [System.IO.File]::WriteAllText($path, $text)
    return $path
}

# Removes the last occurrence of a literal, so the initialiser at the top of
# watch.sh survives and only the reset inside the else branch goes.
function Remove-LastLiteral {
    param([string] $Text, [string] $Literal)
    $at = $Text.LastIndexOf($Literal)
    if ($at -lt 0) { return $Text }
    return $Text.Remove($at, $Literal.Length)
}

try {
    # --------------------------------------------------------------- control
    Write-Host ''
    Write-Host '== control: the real watch.sh must pass' -ForegroundColor Cyan
    $control = Join-Path $sandbox 'control.sh'
    [System.IO.File]::WriteAllText($control, $source)
    $r = Invoke-Harness $control
    if ($r.Code -eq 0) { Ok 'control: exit 0' }
    else { No 'control: exit 0' "exit $($r.Code)" }
    # The skipped count is only in the harness's own summary; the bash harness below it
    # prints "3 passed, 0 failed" without one, so this matches the outer line.
    if ($r.Text -match '(\d+) passed, 0 failed, (\d+) skipped') {
        Ok 'control: nothing failed' "reported $($Matches[1]) passed, 0 failed, $($Matches[2]) skipped"
    } else {
        No 'control: nothing failed' 'the harness reported a failure on the unmodified file'
    }
    # -cmatch, not -match: PowerShell matches case-insensitively, so 'FAIL' would also
    # hit the words "0 failed" in every green summary.
    if ($r.Text -cmatch 'FAIL') {
        No 'control: no FAIL lines' 'the unmodified file produced a FAIL line'
    } else {
        Ok 'control: no FAIL lines'
    }

    # ---------------------------------------------------- the reset is deleted
    Write-Host ''
    Write-Host '== mutation: the clean-round reset is gone' -ForegroundColor Cyan
    $m = New-Mutant 'no-reset' { param($t) Remove-LastLiteral $t 'BAD_ROUNDS=0' }
    $r = Invoke-Harness $m
    if ($r.Code -ne 0) { Ok 'no-reset: exit non-zero' "exit $($r.Code)" }
    else { No 'no-reset: exit non-zero' 'exit 0 on a rule with no reset' }
    if ($r.Text -match 'FAIL a clean round resets the streak') { Ok 'no-reset: the reset assertion caught it' }
    else { No 'no-reset: the reset assertion caught it' 'the right assertion did not fire' }

    # ------------------------------------------------ the threshold is raised
    Write-Host ''
    Write-Host '== mutation: the threshold becomes five' -ForegroundColor Cyan
    $m = New-Mutant 'thresh' { param($t) [regex]::Replace($t, '-ge 3', '-ge 5') }
    $r = Invoke-Harness $m
    if ($r.Code -ne 0) { Ok 'thresh: exit non-zero' "exit $($r.Code)" }
    else { No 'thresh: exit non-zero' 'exit 0 on a rule that stops at five' }
    if ($r.Text -match 'FAIL threshold is three bad rounds') { Ok 'thresh: the threshold assertion caught it' }
    else { No 'thresh: the threshold assertion caught it' 'the right assertion did not fire' }

    # ------------------------------------------------------ exit 1 is removed
    Write-Host ''
    Write-Host '== mutation: the stop no longer exits non-zero' -ForegroundColor Cyan
    $m = New-Mutant 'no-exit' {
        param($t)
        $anchor = $t.IndexOf('stopping after three bad rounds')
        if ($anchor -lt 0) { return $t }
        $at = $t.IndexOf('exit 1', $anchor)
        if ($at -lt 0) { return $t }
        return $t.Remove($at, 'exit 1'.Length).Insert($at, ':      ')
    }
    $r = Invoke-Harness $m
    if ($r.Code -ne 0) { Ok 'no-exit: exit non-zero' "exit $($r.Code)" }
    else { No 'no-exit: exit non-zero' 'exit 0 on a rule that stops silently' }
    if ($r.Text -match 'FAIL stop exits non-zero') { Ok 'no-exit: the exit assertion caught it' }
    else { No 'no-exit: the exit assertion caught it' 'the right assertion did not fire' }

    # --------------------------------------------------------- increment gone
    Write-Host ''
    Write-Host '== mutation: the counter never increments' -ForegroundColor Cyan
    $m = New-Mutant 'no-inc' { param($t) $t.Replace('BAD_ROUNDS=$((BAD_ROUNDS + 1))', ':') }
    $r = Invoke-Harness $m
    if ($r.Code -ne 0) { Ok 'no-inc: exit non-zero' "exit $($r.Code)" }
    else { No 'no-inc: exit non-zero' 'exit 0 on a rule whose counter never moves' }
    if ($r.Text -match 'FAIL counter increments on a bad round') { Ok 'no-inc: the increment assertion caught it' }
    else { No 'no-inc: the increment assertion caught it' 'the right assertion did not fire' }

    # The harness port itself must stay green through every one of those, because
    # the mutations live in the .sh, not in the rule the port executes.
    if ($r.Text -match 'FAIL three bad rounds stop the watcher') {
        No 'no-inc: the executed rule is independent of the file' 'the port broke too'
    } else {
        Ok 'no-inc: the executed rule is independent of the file'
    }
}
finally {
    Remove-Item -LiteralPath $sandbox -Recurse -Force -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host ("{0} passed, {1} failed" -f $passed, $failed)
Write-Host ''

if ($failed -eq 0) { exit 0 }
exit 1
