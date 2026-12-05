#requires -Version 5.1
<#
Run in PowerShell from the folder containing this script.
If Windows blocks the download, review the file first, then run:
    Unblock-File -LiteralPath .\TFT-Slimmer.ps1

List TFT packages and their size:
    powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\TFT-Slimmer.ps1

Close League, TFT and Riot Client, including the tray icon, before cleanup:
    powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\TFT-Slimmer.ps1 -Mode Clean

For a custom install, append -TftPath 'D:\Games\Teamfight Tactics'.
Clean permanently deletes the listed packages after you type TFT.
Riot Client may require a repair and download the files again.
#>
[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [ValidateSet('Scan', 'Clean')]
    [string] $Mode = 'Scan',
    [string] $TftPath
)

Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'
$packageExtensions = @('.pak', '.ucas', '.utoc')

function Format-ByteCount([long] $Bytes) {
    return ('{0:N2} GiB ({1:N0} bytes)' -f ($Bytes / 1GB), $Bytes)
}

function Assert-PlainPath([string] $Path) {
    $part = $Path
    while ($part) {
        $attributes = [IO.File]::GetAttributes($part)
        if (($attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
            throw "Cannot use a symlink or junction: $part"
        }
        $part = [IO.Path]::GetDirectoryName($part)
    }
}

function Get-LiveRoot([string] $Path) {
    if ($Path -notmatch '^[A-Za-z]:[\\/]') { return }
    $full = [IO.Path]::GetFullPath($Path).TrimEnd([char]'\', [char]'/')
    if ([IO.Path]::GetFileName($full) -eq 'Teamfight Tactics') {
        $full = [IO.Path]::Combine($full, 'Live')
    }
    if ($full -notmatch '[\\/]Teamfight Tactics[\\/]Live$') { return }
    return $full
}

function Get-InstallHints {
    if ($env:ProgramData) {
        $installs = Join-Path $env:ProgramData 'Riot Games\RiotClientInstalls.json'
        if ([IO.File]::Exists($installs)) {
            try {
                $info = [IO.File]::ReadAllText($installs) | ConvertFrom-Json
                $mapping = $info.PSObject.Properties['associated_client']
                if ($mapping -and $mapping.Value) {
                    foreach ($entry in $mapping.Value.PSObject.Properties) { $entry.Name }
                }
            } catch { Write-Verbose "Could not read the Riot install list. $_" }
        }
    }
    foreach ($drive in [IO.DriveInfo]::GetDrives()) {
        if ($drive.DriveType -eq [IO.DriveType]::Fixed -and $drive.IsReady) {
            [IO.Path]::Combine($drive.RootDirectory.FullName, 'Riot Games\Teamfight Tactics\Live')
        }
    }
}

function Assert-TftInstall([string] $Root) {
    $drive = [IO.DriveInfo]::new([IO.Path]::GetPathRoot($Root))
    if ($drive.DriveType -notin @([IO.DriveType]::Fixed, [IO.DriveType]::Removable)) {
        throw "Select a local installation. Path: $Root"
    }
    $exe = [IO.Path]::Combine($Root, 'TFT\Binaries\Win64\TFTClient-Win64-Shipping.exe')
    $paks = [IO.Path]::Combine($Root, 'TFT\Content\Paks')
    if (-not [IO.File]::Exists($exe)) { throw "TFT executable not found: $exe" }
    if (-not [IO.Directory]::Exists($paks)) { throw "TFT package folder not found: $paks" }
    Assert-PlainPath $exe
    Assert-PlainPath $paks
}

function Assert-ClientsClosed {
    $running = @(Get-Process | Where-Object {
        $_.ProcessName -match '^(RiotClient.*|LeagueClient.*|League of Legends|TFT|TFTClient.*|Teamfight Tactics)$'
    } | Select-Object -ExpandProperty ProcessName -Unique)
    if ($running.Count -gt 0) {
        throw ("Close the games and exit Riot Client from the system tray. Still running: " + ($running -join ', '))
    }
}

try {
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
        throw 'Run this script on Windows.'
    }
    if ($PSBoundParameters.ContainsKey('TftPath')) {
        $root = Get-LiveRoot $TftPath
        if (-not $root) { throw "Use the full path to Teamfight Tactics or its Live folder for -TftPath." }
        Assert-TftInstall $root
    } else {
        $candidates = @(Get-InstallHints | ForEach-Object { Get-LiveRoot $_ } | Sort-Object -Unique)
        $valid = @(foreach ($candidate in $candidates) {
            if ([IO.Directory]::Exists($candidate)) {
                try { Assert-TftInstall $candidate; $candidate }
                catch { Write-Warning $_.Exception.Message }
            }
        })
        if ($valid.Count -eq 0) {
            throw "TFT not found. Specify the install folder with -TftPath 'D:\Games\Teamfight Tactics'."
        }
        if ($valid.Count -gt 1) {
            throw ("Multiple installations found. Select one with -TftPath." + [Environment]::NewLine + ($valid -join [Environment]::NewLine))
        }
        $root = $valid[0]
    }

    $paksDir = [IO.Path]::Combine($root, 'TFT\Content\Paks')
    $files = @(Get-ChildItem -LiteralPath $paksDir -File -Force | Where-Object {
        $_.Extension -in $packageExtensions -and
        ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0
    } | Sort-Object Name | ForEach-Object {
        [pscustomobject]@{ Name = $_.Name; Bytes = $_.Length; WriteTicks = $_.LastWriteTimeUtc.Ticks }
    })

    Write-Host "Folder: $paksDir"
    [long] $total = 0
    foreach ($file in $files) {
        Write-Host ('{0,18:N0} B  {1}' -f $file.Bytes, $file.Name)
        $total += $file.Bytes
    }
    Write-Host ('{0} packages, {1} total' -f $files.Count, (Format-ByteCount $total))
    if ($files.Count -eq 0) { Write-Host 'No TFT packages found.'; return }
    if ($Mode -eq 'Scan') {
        Write-Host 'To remove these packages, run again with -Mode Clean.'
        return
    }

    if (-not $PSCmdlet.ShouldProcess($paksDir, "Permanently delete $($files.Count) TFT packages")) { return }
    Assert-ClientsClosed
    Write-Host 'TFT will need a repair to play. Riot Client may download these files again.'
    if ((Read-Host 'Type TFT to permanently delete the listed files, or press Enter to cancel') -cne 'TFT') {
        Write-Host 'Canceled.'
        return
    }

    $volume = [IO.DriveInfo]::new([IO.Path]::GetPathRoot($root))
    [long] $freeBefore = $volume.AvailableFreeSpace
    [long] $removedBytes = 0
    $removed = 0
    $skipped = 0
    foreach ($file in $files) {
        try {
            Assert-ClientsClosed
            Assert-TftInstall $root
        } catch {
            Write-Warning $_.Exception.Message
            $skipped = $files.Count - $removed
            break
        }
        $path = [IO.Path]::Combine($paksDir, $file.Name)
        try {
            Assert-PlainPath $path
            $current = [IO.FileInfo]::new($path)
            if (-not $current.Exists -or $current.Length -ne $file.Bytes -or
                $current.LastWriteTimeUtc.Ticks -ne $file.WriteTicks) {
                throw 'File changed after the scan.'
            }
            [IO.File]::Delete($path)
            $removed++
            $removedBytes += $file.Bytes
        } catch {
            $skipped++
            Write-Warning ("Skipped [" + $file.Name + "] " + $_.Exception.Message)
        }
    }
    Write-Host ('Deleted {0} files ({1}). Skipped {2}.' -f $removed, (Format-ByteCount $removedBytes), $skipped)
    Write-Host ('Drive free space change: {0:+#,##0;-#,##0;0} bytes' -f ($volume.AvailableFreeSpace - $freeBefore))
    if ($removed -gt 0) { Write-Host 'To restore TFT, open Riot Client > Profile > Settings > Teamfight Tactics > Repair.' }
    if ($skipped -gt 0) { exit 2 }
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
