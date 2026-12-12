# What each VintageCode process holds while the app sits idle.
#
# Three numbers, and they are not the same question:
#   WorkingSetPrivate  what Task Manager shows in its Memory column, and what the app really costs
#   PrivateMemorySize  private bytes in total, committed
#   WorkingSet         everything mapped, *including DLL pages shared with the other processes* — summing this across
#                      five processes counts the same shared pages five times, which is how an earlier reading said 540 MB
#
# Run: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/profile-idle.ps1
$counters = @{}
Get-CimInstance Win32_PerfRawData_PerfProc_Process -ErrorAction SilentlyContinue | ForEach-Object {
    $counters[[int]$_.IDProcess] = [double]$_.WorkingSetPrivate
}

$rows = Get-CimInstance Win32_Process -Filter "Name = 'VintageCode.exe'" | ForEach-Object {
    $process = Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue
    if (-not $process) { return }
    $type = if ($_.CommandLine -match '--type=([a-z-]+)') { $Matches[1] } else { 'main' }
    [pscustomobject]@{
        Id           = $process.Id
        Type         = $type
        TaskManager  = [math]::Round(($counters[[int]$_.ProcessId] / 1MB), 1)
        PrivateMB    = [math]::Round($process.PrivateMemorySize64 / 1MB, 1)
        WorkingSetMB = [math]::Round($process.WorkingSet64 / 1MB, 1)
    }
}

$rows | Sort-Object TaskManager -Descending | Format-Table -AutoSize
"processes:        {0}" -f $rows.Count
"Task Manager sum: {0} MB" -f [math]::Round(($rows | Measure-Object TaskManager -Sum).Sum, 1)
"private sum:      {0} MB" -f [math]::Round(($rows | Measure-Object PrivateMB -Sum).Sum, 1)
"working set sum:  {0} MB (counts shared pages once per process)" -f [math]::Round(($rows | Measure-Object WorkingSetMB -Sum).Sum, 1)
