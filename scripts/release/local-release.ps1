# Vision: run the same seven steps as scripts/release/local-release.sh --dry-run
# without needing bash. Prints the same step headers and messages, performs every
# read-only check the real run performs, and writes nothing.
#
# RUN:
#   powershell -ExecutionPolicy Bypass -File "C:\Users\almod\Downloads\vintagecode\scripts\release\local-release.ps1" 2.2.9
#
# FLAGS (mirror the .sh):
#   --dry-run      implicit; accepted so the .sh command line works verbatim
#   --skip-build   skip step 2's build lines
#   -NoNet         skip the token lookup, the tag lookup and the three URL checks
#
# What this proves: every on-disk precondition of a real release, and the exact
# text step 5's two sed expressions would produce. What it does not prove: that
# electron-builder succeeds, that uploads are accepted, that wrangler deploys.
# Those need bun, a token and a network, and are printed, not claimed.

[CmdletBinding()]
param(
    [Parameter(Position = 0)] [string] $Version = '',
    [string] $Repo = 'C:\Users\almod\Downloads\vintagecode',
    [switch] $SkipBuild,
    [switch] $NoNet,
    # The .sh flags land here; with CmdletBinding they cannot sit in $args.
    [Parameter(ValueFromRemainingArguments = $true)] [string[]] $Remaining = @()
)

$ErrorActionPreference = 'Continue'

$Owner      = 'syace01'
$Project    = 'vintagecode'
$Api        = "https://api.github.com/repos/$Owner/$Project"
$AssetBase  = 'VintageCode-Setup'
$Desktop    = Join-Path $Repo 'src\packages\desktop'
$Dist       = Join-Path $Desktop 'dist'
$SiteUpdates = Join-Path $Repo 'site\updates'

function Say  { param([string] $Text) Write-Host $Text }
function Step { param([string] $Text) Write-Host ''; Write-Host "== $Text" }
function Die  { param([string] $Text)
    [Console]::Error.WriteLine("STOP: $Text")
    exit 1
}
function Warn { param([string] $Text) Write-Host "  warn: $Text" -ForegroundColor Yellow }
function Good { param([string] $Text) Write-Host "  PASS $Text" -ForegroundColor Green }
function Bad  { param([string] $Text) Write-Host "  FAIL $Text" -ForegroundColor Red; $script:Failures++ }

$script:Failures = 0

# ------------------------------------------------------------------ arguments

# Accept the .sh flags so the documented command line works unchanged.
foreach ($a in $Remaining) {
    switch -Regex ($a) {
        '^--dry-run$'    { }
        '^--skip-build$' { $SkipBuild = $true; break }
        '^-NoNet$'       { $NoNet = $true; break }
        '^-'             { [Console]::Error.WriteLine("unknown flag: $a"); exit 2 }
        default          { if (-not $Version) { $Version = $a } }
    }
}

if (-not $Version) { Die 'give a version, for example 2.2.9' }
if ($Version -notmatch '^\d+\.\d+\.\d+$') { Die "bad version: $Version (want x.y.z)" }

$Tag       = "v$Version"
$Asset     = "$AssetBase-$Version-win-x64.exe"
$Installer = Join-Path $Dist 'vintagecode-desktop-win-x64.exe'
$Blockmap  = "$Installer.blockmap"
$Manifest  = Join-Path $Dist 'latest.yml'
$Redirects = Join-Path $SiteUpdates '_redirects'

Say 'DRY RUN: this prints the steps and changes nothing.'

# ------------------------------------------------------------- 1. the token

Step '1. GitHub token'
$tokenFound = $false
if (-not $NoNet) {
    try {
        $probe = "protocol=https`nhost=github.com`n`n" | & git.exe credential fill 2>$null
        $pw = @($probe | Where-Object { $_ -like 'password=*' })
        if ($pw.Count -gt 0 -and ($pw[0].Substring(9)).Length -gt 0) { $tokenFound = $true }
    } catch {
        $tokenFound = $false
    }
}
if ($tokenFound) {
    Say "  token found for $Owner (not printed)"
} elseif ($NoNet) {
    Say '  skipped by -NoNet; a real run would look it up with git credential fill'
} else {
    Say '  no token found; a real run would stop here'
}

# -------------------------------------------------------------- 2. the build

Step "2. Build the Windows installer $Version"
if ($SkipBuild) {
    Say '  skipped by --skip-build'
} else {
    Say "  would run: cd $Desktop && bun run script/sync-workspace.ts"
    Say "  would run: cd $Desktop && OPENCODE_CHANNEL=prod OPENCODE_VERSION=$Version bun run build"
    Say "  would run: OPENCODE_CHANNEL=prod OPENCODE_VERSION=$Version bunx electron-builder \"
    Say '             --win --x64 --publish never --config electron-builder.config.ts'
}
Say "  would check that latest.yml says $Version"

# The real run dies on each of these. Check them now so the first real run
# does not stop at step 2 after a build.
$diskOk = $true
if (-not (Test-Path -LiteralPath $Installer)) {
    Warn "installer not on disk yet: $Installer"
    $diskOk = $false
} else {
    $bytes = (Get-Item -LiteralPath $Installer).Length
    Say ("  installer on disk: {0} bytes" -f $bytes)
}
if (-not (Test-Path -LiteralPath $Manifest)) {
    Warn "latest.yml not on disk yet: $Manifest"
    $diskOk = $false
} else {
    $inManifest = ''
    foreach ($line in (Get-Content -LiteralPath $Manifest)) {
        if ($line -match '^version:\s*(.+?)\s*$') { $inManifest = $Matches[1]; break }
    }
    if ($inManifest -eq $Version) {
        Good "latest.yml already says $Version"
    } else {
        Say "  latest.yml says $inManifest (a real run rebuilds it for $Version at this step)"
    }
}
if (-not $diskOk) { Say '  (expected on a dry run before the build; step 2 of a real run creates both)' }

# ------------------------------------------------------------ 3. the release

Step "3. Release $Tag"
if ($NoNet) {
    Say "  would look up $Tag and create it if missing (skipped by -NoNet)"
} else {
    $code = 0
    try {
        $r = Invoke-WebRequest -Uri "$Api/releases/tags/$Tag" -Method GET `
            -UseBasicParsing -TimeoutSec 30 -ErrorAction Stop
        $code = [int]$r.StatusCode
    } catch {
        if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
    }
    if ($code -eq 200) {
        Say '  release exists'
    } elseif ($code -eq 404) {
        Say '  not found (404), a real run would create it'
    } elseif ($code -eq 0) {
        Say '  could not reach the API; a real run would stop here'
    } else {
        Say "  lookup returned $code"
    }
}

# ------------------------------------------------------------- 4. the assets

Step '4. Upload the three assets'
foreach ($pair in @(
        @($Installer, $Asset),
        @($Blockmap, "$Asset.blockmap"),
        @($Manifest, 'latest.yml')
    )) {
    $file = $pair[0]; $name = $pair[1]
    if (Test-Path -LiteralPath $file) {
        Say ("  would upload {0} ({1} bytes)" -f $name, (Get-Item -LiteralPath $file).Length)
    } else {
        Say "  missing: $file"
    }
}

# --------------------------------------------------- 5. the feed files on disk

Step '5. Write the tag into site/updates'
Say "  would set the tag in site/updates/_redirects to $Tag"
Say '  would copy dist/latest.yml to site/updates/latest.yml'

if (-not (Test-Path -LiteralPath $Redirects)) {
    Bad "missing $Redirects"
} else {
    $before = Get-Content -LiteralPath $Redirects
    $currentTag = ''
    foreach ($line in $before) {
        if ($line -match 'releases/download/(v[0-9.]+)') { $currentTag = $Matches[1]; break }
    }
    Say "  current: releases/download/$currentTag"

    # The two sed expressions from local-release.sh step 5, applied in memory.
    $after = foreach ($line in $before) {
        $l = [regex]::Replace($line, 'releases/download/v[0-9][0-9.]*', "releases/download/$Tag")
        [regex]::Replace($l, "$AssetBase-[0-9][0-9.]*-win-x64", "$AssetBase-$Version-win-x64")
    }

    $changed = 0
    for ($i = 0; $i -lt $before.Count; $i++) {
        if ($before[$i] -ne $after[$i]) {
            $changed++
            Say ("  line {0} before: {1}" -f ($i + 1), $before[$i])
            Say ("  line {0} after : {1}" -f ($i + 1), $after[$i])
        }
    }

    if ($changed -eq 0) {
        Say "  nothing to change: _redirects already points at $Tag"
    } else {
        Good "step 5 would rewrite $changed line(s); $Tag and $Asset appear everywhere expected"
    }

    # Every download route must carry both the tag and the asset name, or the
    # feed serves a 404 after the version bump.
    $afterText = ($after -join "`n")
    $routes = @('/vintagecode-desktop-win-x64.exe ', '/vintagecode-desktop-win-x64.exe.blockmap ')
    foreach ($route in $routes) {
        $hit = @($after | Where-Object { $_.StartsWith($route) })
        if ($hit.Count -eq 0) { Bad "route missing from _redirects: $route"; continue }
        if ($hit[0] -notmatch [regex]::Escape($Tag)) { Bad "route $($route.Trim()) would not carry $Tag" }
        elseif ($hit[0] -notmatch [regex]::Escape($Asset)) { Bad "route $($route.Trim()) would not carry $Asset" }
        else { Good "route $($route.Trim()) -> $Tag / $Asset" }
    }
    if ($afterText -notmatch [regex]::Escape($Tag)) { Bad "no line would carry $Tag" }
}

# --------------------------------------------------------------- 6. the deploys

Step '6. Deploy the two Pages projects'
Say "  would run: bunx wrangler pages deploy site --project-name $Project --branch main"
Say '  would run: bunx wrangler pages deploy site/updates --project-name vintagecode-updates --branch main'

# ------------------------------------------------------------------ 7. checks

Step '7. Check the public URLs'
Say '  would expect: releases/latest 302, latest.yml 200, installer 206'

if ($NoNet) {
    Say '  skipped by -NoNet'
} else {
    function Get-Status {
        param([string] $Url, [switch] $NoRedirect, [switch] $Range, [int] $TimeoutSec = 30)
        try {
            $p = @{
                Uri                = $Url
                Method             = 'GET'
                UseBasicParsing    = $true
                TimeoutSec         = $TimeoutSec
                MaximumRedirection = $(if ($NoRedirect) { 0 } else { 5 })
            }
            if ($Range) { $p['Headers'] = @{ Range = 'bytes=0-1023' } }
            $r = Invoke-WebRequest @p -ErrorAction Stop
            return [int]$r.StatusCode
        } catch {
            if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode }
            return 0
        }
    }

    $checks = @(
        @('releases/latest', 302, "https://github.com/$Owner/$Project/releases/latest", 'nr'),
        @('latest.yml',      200, 'https://vintagecode-updates.pages.dev/latest.yml', ''),
        @('installer',       206, 'https://vintagecode-updates.pages.dev/vintagecode-desktop-win-x64.exe', 'r')
    )
    foreach ($c in $checks) {
        $name = $c[0]; $want = $c[1]; $url = $c[2]; $mode = $c[3]
        $got = Get-Status -Url $url -NoRedirect:($mode -eq 'nr') -Range:($mode -eq 'r') -TimeoutSec 90
        if ($got -eq $want) { Good "$name ($got)" } else { Bad "$name ($got, want $want)" }
    }
}

# -------------------------------------------------------------------- the end

Step 'Done'
if ($script:Failures -eq 0) {
    Say 'Dry run finished. Nothing was built, uploaded or deployed.'
    Say "  Next: bash scripts/release/local-release.sh $Version   (real run, publishes $Tag)"
    exit 0
}
Say "Some checks failed ($($script:Failures)). Look above."
exit 1
