<#
.SYNOPSIS
    KlinikTakip-MacroDental-Sync zamanlanmış görevini kurar ya da kaldırır.
.DESCRIPTION
    Görev her 1 dakikada bir, penceresiz (S4U oturumu) ve kimse oturum açmamışken de çalışır.
    Yönetici olarak açılmış PowerShell gerekir.
.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File install-task.ps1
.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File install-task.ps1 -Uninstall
#>
[CmdletBinding()]
param([switch]$Uninstall)

$ErrorActionPreference = 'Stop'
$gorevAdi = 'KlinikTakip-MacroDental-Sync'
$script = Join-Path $PSScriptRoot 'macrodental-sync.ps1'
$config = Join-Path $PSScriptRoot 'sync-config.json'

try {
    $kimlik = [Security.Principal.WindowsIdentity]::GetCurrent()
    $yonetici = (New-Object Security.Principal.WindowsPrincipal($kimlik)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    if (-not $yonetici) { throw 'Bu script yönetici olarak açılmış PowerShell penceresinde çalıştırılmalıdır.' }

    $mevcut = Get-ScheduledTask -TaskName $gorevAdi -ErrorAction SilentlyContinue
    if ($Uninstall) {
        if ($null -eq $mevcut) { Write-Host "Görev zaten kurulu değil: $gorevAdi"; exit 0 }
        Stop-ScheduledTask -TaskName $gorevAdi -ErrorAction SilentlyContinue
        Unregister-ScheduledTask -TaskName $gorevAdi -Confirm:$false
        Write-Host "Görev kaldırıldı: $gorevAdi"
        exit 0
    }

    if (-not (Test-Path -LiteralPath $script)) { throw "Bulunamadı: $script" }
    if (-not (Test-Path -LiteralPath $config)) { throw "Önce sync-config.example.json dosyasını sync-config.json olarak kopyalayıp doldurun: $config" }

    $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $eylem = New-ScheduledTaskAction -Execute $ps -WorkingDirectory $PSScriptRoot `
        -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
    $tetik = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1)
    $ayar = New-ScheduledTaskSettingsSet -Hidden -StartWhenAvailable -MultipleInstances IgnoreNew `
        -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
    $sahip = New-ScheduledTaskPrincipal -UserId $kimlik.Name -LogonType S4U -RunLevel Limited

    Register-ScheduledTask -TaskName $gorevAdi -Action $eylem -Trigger $tetik -Settings $ayar -Principal $sahip -Force `
        -Description 'MacroDental randevu ve hastalarını Klinik-Takip''e aktarır (kaynak salt okunur).' | Out-Null
    Write-Host "Görev kuruldu: $gorevAdi (her 1 dakikada bir, gizli)"
    Write-Host "Günlük: $(Join-Path $PSScriptRoot 'macrodental-sync.log')"
    exit 0
} catch {
    Write-Host "HATA: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
