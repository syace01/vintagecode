# one-shot: close the app, make sure usageAutoReset is set while the settings
# file is authoritative, then relaunch. started detached by install.ps1 so the
# running turn gets a couple of minutes to finish before the window closes.

param(
  [int]$DelaySeconds = 120,
  [Parameter(Mandatory = $true)][string]$AppExe
)

$ErrorActionPreference = 'Continue'

Start-Sleep -Seconds $DelaySeconds

$appPath = [IO.Path]::GetFullPath($AppExe)

Get-Process -Name 'VintageCode' -ErrorAction SilentlyContinue |
  Where-Object { $_.Path -eq $appPath } |
  ForEach-Object { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue }

Start-Sleep -Seconds 3

foreach ($dir in @('ai.vintagecode.desktop', 'ai.vintagecode.desktop.dev', 'ai.vintagecode.desktop.beta')) {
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
  } catch {}
}

if (Test-Path -LiteralPath $appPath) {
  Start-Process -FilePath $appPath -WorkingDirectory (Split-Path -Parent $appPath)
}
