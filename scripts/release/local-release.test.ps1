# Tests scripts/release/local-release.ps1 by running the real script against
# throwaway fixture repos. No bash, no network, no mocks: each case builds a small
# tree in %TEMP%, points -Repo at it, and asserts on the output and the exit code.
#
# RUN:
#   powershell -ExecutionPolicy Bypass -File "C:\Users\almod\Downloads\vintagecode\scripts\release\local-release.test.ps1"
#
# The cases that matter are step 5's two sed rewrites: a version bump must move both
# the tag and the asset name on every download route, an already-current file must
# report no change, and a file with a route removed must fail rather than ship a
# feed that 404s.

[CmdletBinding()]
param(
    [string] $Script = ''
)

$ErrorActionPreference = 'Continue'

if (-not $Script) {
    $Script = Join-Path $PSScriptRoot 'local-release.ps1'
}
$Script = (Resolve-Path -LiteralPath $Script).Path

# The child host: whatever is running this test.
$hostExe = Join-Path $PSHOME 'powershell.exe'
if (-not (Test-Path -LiteralPath $hostExe)) { $hostExe = Join-Path $PSHOME 'pwsh.exe' }
if (-not (Test-Path -LiteralPath $hostExe)) { $hostExe = 'powershell.exe' }

$passed = 0
$failed = 0
$sandbox = Join-Path ([System.IO.Path]::GetTempPath()) ("vc-release-test-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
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

# A fixture repo holding only what local-release.ps1 touches.
function New-Fixture {
    param(
        [string] $Name,
        [string] $RedirectsText = '',
        [string] $ManifestText  = '',
        [switch] $NoRedirects
    )
    $root = Join-Path $sandbox $Name
    $updates = Join-Path $root 'site\updates'
    $dist = Join-Path $root 'src\packages\desktop\dist'
    New-Item -ItemType Directory -Path $updates -Force | Out-Null
    New-Item -ItemType Directory -Path $dist -Force | Out-Null

    if (-not $NoRedirects) {
        # Written with LF so the fixture matches the real file byte for byte.
        [System.IO.File]::WriteAllText((Join-Path $updates '_redirects'), $RedirectsText)
    }
    if ($ManifestText) {
        [System.IO.File]::WriteAllText((Join-Path $updates 'latest.yml'), $ManifestText)
        [System.IO.File]::WriteAllText((Join-Path $dist 'latest.yml'), $ManifestText)
    }
    return $root
}

function Invoke-Release {
    param([string] $Root, [string[]] $CliArgs)
    $argv = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $Script) + $CliArgs + @('-Repo', $Root)
    $out = & $hostExe @argv 2>&1
    $code = $LASTEXITCODE
    [pscustomobject]@{
        Code = $code
        Text = (@($out) | Out-String)
    }
}

function Test-Contains {
    param([string] $Name, [string] $Text, [string] $Needle)
    if ($Text.Contains($Needle)) { Ok $Name "found: $Needle" }
    else { No $Name "missing: $Needle" }
}

function Test-Exit {
    param([string] $Name, [int] $Got, [int] $Want)
    if ($Got -eq $Want) { Ok $Name "exit $Got" }
    else { No $Name "exit $Got, want $Want" }
}

# The real site/updates/_redirects, verbatim: four lines, two carrying the tag.
$RedirectsAt228 = @'
/latest.yml                               /latest.yml 200
/vintagecode-desktop-win-x64.exe          https://github.com/syace01/vintagecode/releases/download/v2.2.8/VintageCode-Setup-2.2.8-win-x64.exe 302
/vintagecode-desktop-win-x64.exe.blockmap https://github.com/syace01/vintagecode/releases/download/v2.2.8/VintageCode-Setup-2.2.8-win-x64.exe.blockmap 302
/*                                        https://vintagecode.pages.dev/:splat 302
'@

$ManifestAt228 = @'
version: 2.2.8
files:
  - url: vintagecode-desktop-win-x64.exe
    sha512: vr11Lx/6C6+q75FxWbjLkWNFLeLS3RtjlavqknHpLTIRwvsEDkezajKVyS+1vh3OAeyZT20tLOx0Dgbi7T7ClA==
    size: 266157987
path: vintagecode-desktop-win-x64.exe
sha512: vr11Lx/6C6+q75FxWbjLkWNFLeLS3RtjlavqknHpLTIRwvsEDkezajKVyS+1vh3OAeyZT20tLOx0Dgbi7T7ClA==
releaseDate: '2026-12-10T23:30:51.853Z'
'@

try {
    # ------------------------------------------------------------------ case 1
    Write-Host ''
    Write-Host '== case 1: bump 2.2.8 -> 2.2.9' -ForegroundColor Cyan
    $root = New-Fixture -Name 'bump' -RedirectsText $RedirectsAt228 -ManifestText $ManifestAt228
    $r = Invoke-Release -Root $root -CliArgs @('2.2.9', '-NoNet', '--skip-build')
    Test-Exit 'bump: exit code' $r.Code 0
    Test-Contains 'bump: current tag read' $r.Text 'current: releases/download/v2.2.8'
    Test-Contains 'bump: two lines rewritten' $r.Text 'step 5 would rewrite 2 line(s)'
    Test-Contains 'bump: exe route carries new tag' $r.Text 'PASS route /vintagecode-desktop-win-x64.exe -> v2.2.9 / VintageCode-Setup-2.2.9-win-x64.exe'
    Test-Contains 'bump: blockmap route carries new tag' $r.Text 'PASS route /vintagecode-desktop-win-x64.exe.blockmap -> v2.2.9 / VintageCode-Setup-2.2.9-win-x64.exe'
    # Only changed lines are printed, so an untouched line must be absent from the diff.
    if ($r.Text -match 'before: /latest\.yml') {
        No 'bump: passthrough line untouched' 'the /latest.yml passthrough line was rewritten'
    } else {
        Ok 'bump: passthrough line untouched'
    }
    Test-Contains 'bump: latest.yml version noted' $r.Text 'latest.yml says 2.2.8'

    # The old tag must not survive in the predicted lines. Only the 'after :' lines are the
    # prediction; the 'before:' lines print the old tag on purpose, so scanning the whole
    # output would fail on a correct rewrite.
    $afterLines = @($r.Text -split "`n" | Where-Object { $_ -match 'after :' })
    $staleLines = @($afterLines | Where-Object { $_ -match 'VintageCode-Setup-2\.2\.8-win-x64' })
    if ($afterLines.Count -ne 2) {
        No 'bump: no stale 2.2.8 asset name' "$($afterLines.Count) predicted line(s) printed, want 2"
    } elseif ($staleLines.Count -gt 0) {
        No 'bump: no stale 2.2.8 asset name' 'the predicted _redirects still contains a 2.2.8 asset'
    } else {
        Ok 'bump: no stale 2.2.8 asset name'
    }

    # ------------------------------------------------------------------ case 2
    Write-Host ''
    Write-Host '== case 2: already current' -ForegroundColor Cyan
    $root = New-Fixture -Name 'current' -RedirectsText $RedirectsAt228 -ManifestText $ManifestAt228
    $r = Invoke-Release -Root $root -CliArgs @('2.2.8', '-NoNet', '--skip-build')
    Test-Exit 'current: exit code' $r.Code 0
    Test-Contains 'current: nothing to change' $r.Text 'nothing to change: _redirects already points at v2.2.8'
    Test-Contains 'current: manifest agrees' $r.Text 'PASS latest.yml already says 2.2.8'

    # ------------------------------------------------------------------ case 3
    Write-Host ''
    Write-Host '== case 3: a download route is missing' -ForegroundColor Cyan
    $BrokenRedirects = @'
/latest.yml                               /latest.yml 200
/vintagecode-desktop-win-x64.exe          https://github.com/syace01/vintagecode/releases/download/v2.2.8/VintageCode-Setup-2.2.8-win-x64.exe 302
/*                                        https://vintagecode.pages.dev/:splat 302
'@
    $root = New-Fixture -Name 'noroute' -RedirectsText $BrokenRedirects -ManifestText $ManifestAt228
    $r = Invoke-Release -Root $root -CliArgs @('2.2.9', '-NoNet', '--skip-build')
    Test-Exit 'noroute: exit code' $r.Code 1
    Test-Contains 'noroute: blockmap route reported missing' $r.Text 'FAIL route missing from _redirects: /vintagecode-desktop-win-x64.exe.blockmap'
    Test-Contains 'noroute: one line still rewritten' $r.Text 'step 5 would rewrite 1 line(s)'

    # ------------------------------------------------------------------ case 4
    Write-Host ''
    Write-Host '== case 4: no _redirects at all' -ForegroundColor Cyan
    $root = New-Fixture -Name 'nofile' -NoRedirects -ManifestText $ManifestAt228
    $r = Invoke-Release -Root $root -CliArgs @('2.2.9', '-NoNet', '--skip-build')
    Test-Exit 'nofile: exit code' $r.Code 1
    # One check, not two: '_redirects' appears in ordinary step-5 chatter, so the
    # assertion has to be the failure line itself and the path together.
    if ($r.Text -match 'FAIL missing .*_redirects') {
        Ok 'nofile: failure names the missing file'
    } else {
        No 'nofile: failure names the missing file' 'no FAIL line carrying _redirects'
    }

    # ------------------------------------------------------------------ case 5
    Write-Host ''
    Write-Host '== case 5: bad version' -ForegroundColor Cyan
    $root = New-Fixture -Name 'badver' -RedirectsText $RedirectsAt228
    $r = Invoke-Release -Root $root -CliArgs @('2.2', '-NoNet')
    Test-Exit 'badver: exit code' $r.Code 1
    Test-Contains 'badver: refuses the shape' $r.Text 'STOP: bad version: 2.2 (want x.y.z)'

    # ------------------------------------------------------------------ case 6
    Write-Host ''
    Write-Host '== case 6: unknown flag' -ForegroundColor Cyan
    $root = New-Fixture -Name 'badflag' -RedirectsText $RedirectsAt228
    $r = Invoke-Release -Root $root -CliArgs @('2.2.9', '--nope')
    Test-Exit 'badflag: exit code' $r.Code 2

    # ------------------------------------------------------------------ case 7
    Write-Host ''
    Write-Host '== case 7: no version at all' -ForegroundColor Cyan
    $root = New-Fixture -Name 'nover' -RedirectsText $RedirectsAt228
    $r = Invoke-Release -Root $root -CliArgs @('-NoNet')
    Test-Exit 'nover: exit code' $r.Code 1
    Test-Contains 'nover: asks for one' $r.Text 'STOP: give a version, for example 2.2.9'
}
finally {
    Remove-Item -LiteralPath $sandbox -Recurse -Force -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host ("{0} passed, {1} failed" -f $passed, $failed)
Write-Host ''

if ($failed -eq 0) { exit 0 }
exit 1
