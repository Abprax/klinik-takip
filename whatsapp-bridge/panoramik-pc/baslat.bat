@echo off
rem ======================================================================
rem  Klinik Takip - WhatsApp Koprusu (Film + Randevu Hatirlatma)
rem  Panoramik PC kurulum + arka plan hizmeti.
rem
rem  Bu dosyayi .env ile ayni klasore koyup cift tiklayin (yonetici izni ister):
rem   - Node.js'i kontrol eder (yoksa kurar), projeyi GitHub'dan indirir/gunceller
rem     (QR oturumu wa-auth silinmez), gerekli paketleri yukler.
rem   - Kopruyu Windows Gorev Zamanlayicisi'na "bilgisayar acilinca baslat"
rem     olarak kaydeder. Kopru pencere olmadan ARKA PLANDA calisir; pencere
rem     kapatilsa bile durmaz, cokerse kendini yeniden baslatir, yalnizca
rem     bilgisayar kapaninca kapanir. Her gece 04:00'te guncelleme kontrol eder.
rem   - Son olarak canli kayitlari gosterir; bu pencereyi kapatabilirsiniz.
rem
rem  Diger kullanimlar:
rem    baslat.bat /durdur  -> arka plandaki kopruyu durdurur (acilista yine baslar)
rem    baslat.bat /kaldir  -> kopruyu durdurur ve otomatik baslatmayi kaldirir
rem    baslat.bat /arka    -> (Gorev Zamanlayici kullanir, elle calistirmayin)
rem ======================================================================
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"

set "KT_BASE=%~dp0"
set "KT_SELF=%~f0"
set "KT_APP=%KT_BASE%klinik-takip"
set "KT_BRIDGE=%KT_APP%\whatsapp-bridge"
set "KT_ZIP=https://github.com/Abprax/klinik-takip/archive/refs/heads/main.zip"
set "KLINIK_ENV_FILE=%KT_BASE%.env"
set "KT_LOG=%KT_BASE%kopru.log"
set "KT_LOG_OLD=%KT_BASE%kopru-eski.log"
set "KT_NODE_FILE=%KT_BASE%.kt-node-path"
set "KT_TASK=KlinikTakipWhatsAppKoprusu"
set "STARTUP_LNK=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\Klinik Takip WhatsApp Koprusu.lnk"
set "KT_ARG=%~1"

if /i "%KT_ARG%"=="/arka" goto :arka

title Klinik Takip - WhatsApp Koprusu Kurulum

rem ------------------------------------------------------- Yonetici izni
fltmc >nul 2>nul
if not errorlevel 1 goto :is_admin
echo Yonetici izni isteniyor. Acilan pencerede "Evet" deyin...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$a=@{FilePath=$env:KT_SELF; Verb='RunAs'}; if ($env:KT_ARG) { $a.ArgumentList=$env:KT_ARG }; try { Start-Process @a -ErrorAction Stop } catch { exit 1 }"
if not errorlevel 1 exit /b 0
echo.
echo HATA: Yonetici izni verilmedi. Kopru arka plan hizmeti olarak kurulamaz.
echo baslat.bat dosyasini tekrar acip "Evet" deyin.
pause
exit /b 1

:is_admin
if /i "%KT_ARG%"=="/durdur" goto :do_stop
if /i "%KT_ARG%"=="/kaldir" goto :do_remove

if exist "%KLINIK_ENV_FILE%" goto :env_ok
echo HATA: .env dosyasi bu klasorde bulunamadi:
echo   %KT_BASE%
echo baslat.bat ve .env ayni klasorde olmalidir (zip'i once disari cikarin).
pause
exit /b 1
:env_ok

rem ---------------------------------------------------------------- 1) Node.js
call :find_node
if defined NODE_EXE goto :node_ok

echo [1/5] Node.js bulunamadi, kuruluyor. Bu islem birkac dakika surebilir...
where winget >nul 2>nul && winget install --id OpenJS.NodeJS.LTS -e --silent --scope machine --accept-package-agreements --accept-source-agreements
call :find_node
if defined NODE_EXE goto :node_ok

echo winget ile kurulamadi; Node.js dogrudan nodejs.org adresinden indiriliyor...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol='Tls12'; $v=(Invoke-RestMethod 'https://nodejs.org/dist/index.json' | Where-Object { $_.lts } | Select-Object -First 1).version; $f=Join-Path $env:PUBLIC ('node-'+$v+'-x64.msi'); Invoke-WebRequest ('https://nodejs.org/dist/'+$v+'/node-'+$v+'-x64.msi') -OutFile $f -UseBasicParsing; Start-Process msiexec.exe -ArgumentList '/i',$f,'/passive','/norestart' -Wait; Remove-Item $f -Force"
call :find_node
if defined NODE_EXE goto :node_ok

echo HATA: Node.js kurulamadi. Internet baglantisini kontrol edip bu dosyayi tekrar calistirin.
pause
exit /b 1

:node_ok
for %%d in ("%NODE_EXE%") do set "NODE_DIR=%%~dpd"
set "PATH=%NODE_DIR%;%PATH%"
set "NPM_CMD=%NODE_DIR%npm.cmd"
rem Arka plan gorevi (SYSTEM hesabi) ayni Node.js'i kullansin diye yol kaydedilir.
>"%KT_NODE_FILE%" echo %NODE_EXE%
echo [1/5] Node.js hazir: %NODE_EXE%

rem ------------------------------------------ 2) Calisan eski kopruleri durdur
echo [2/5] Calisan kopru varsa durduruluyor...
set "KT_MODE=STOP"
call :run_ps
if exist "%STARTUP_LNK%" del /f /q "%STARTUP_LNK%" >nul 2>nul

rem ------------------------------------------------------- 3) Proje dosyalari
rem Surum kontrolu + guvenli guncelleme (wa-auth / node_modules / .env korunur).
echo [3/5] Proje surumu kontrol ediliyor...
set "KT_MODE=SYNC"
call :run_ps
if exist "%KT_BRIDGE%\index.mjs" goto :app_ok
echo HATA: Proje dosyalari indirilemedi. Internet baglantisini kontrol edip tekrar deneyin.
pause
exit /b 1
:app_ok
echo [3/5] Proje dosyalari hazir.

rem ------------------------------------------------------------ 4) Paketler
call :ensure_deps
if errorlevel 1 (
  echo HATA: Paketler yuklenemedi. Internet baglantisini kontrol edip tekrar deneyin.
  pause
  exit /b 1
)
echo [4/5] Paketler hazir.

rem ------------------------------------- 5) Arka plan hizmeti (Gorev Zamanlayici)
echo [5/5] Kopru arka plan hizmeti olarak kaydediliyor...
set "KT_MODE=TASKREG"
call :run_ps
if errorlevel 1 (
  echo HATA: Gorev Zamanlayici kaydi yapilamadi.
  pause
  exit /b 1
)
rem Fis takiliyken bilgisayarin uyku/hazirda bekletmeye gecmesini kapat (kopru surekli calismali).
powercfg /change standby-timeout-ac 0 >nul 2>nul
powercfg /change hibernate-timeout-ac 0 >nul 2>nul
rem Windows Hizli Baslatma'yi kapat: aciksa "Kapat" sonrasi acilista gorev tetiklenmeyebilir.
reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Power" /v HiberbootEnabled /t REG_DWORD /d 0 /f >nul 2>nul

if not exist "%KT_LOG%" type nul >"%KT_LOG%"
schtasks /run /tn "%KT_TASK%" >nul
set "KT_MODE=TASKCHECK"
call :run_ps
if errorlevel 1 (
  echo UYARI: Arka plan gorevi baslatilamadi. Bilgisayari yeniden baslatmayi deneyin.
) else (
  echo [5/5] Kopru arka planda calisiyor.
)

echo.
echo ================================================================
echo  KURULUM TAMAM. Kopru ARKA PLANDA calisiyor.
echo  - Bu pencereyi KAPATABILIRSINIZ; kopru calismaya devam eder.
echo  - Bilgisayar acildiginda kopru kendiliginden baslar.
echo  - QR gerekirse asagida ve Klinik Takip ^> Randevu ^& Vardiya ^>
echo    WhatsApp Hatirlatma ekraninda gorunur.
echo  Asagida koprunun canli kayitlari akiyor:
echo ================================================================
echo.
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Content -LiteralPath $env:KT_LOG -Tail 30 -Wait -Encoding UTF8"
exit /b 0

rem ------------------------------------------------------------ /durdur
:do_stop
set "KT_MODE=STOP"
call :run_ps
echo Kopru durduruldu. Bilgisayar yeniden acildiginda tekrar baslayacak.
echo Hemen tekrar baslatmak icin baslat.bat dosyasini calistirin.
pause
exit /b 0

rem ------------------------------------------------------------ /kaldir
:do_remove
set "KT_MODE=STOP"
call :run_ps
set "KT_MODE=TASKUNREG"
call :run_ps
if exist "%STARTUP_LNK%" del /f /q "%STARTUP_LNK%" >nul 2>nul
echo Kopru durduruldu ve otomatik baslatma kaldirildi.
echo (QR oturumu ve dosyalar silinmedi; tekrar kurmak icin baslat.bat'i calistirin.)
pause
exit /b 0

rem ====================================================================
rem  /arka : Gorev Zamanlayici tarafindan SYSTEM hesabiyla, pencere olmadan
rem  calistirilir. Hic durmayan dongu: guncelle -> paketler -> kopru.
rem  Tum cikti kopru.log dosyasina yazilir.
rem ====================================================================
:arka
set "KT_ARKA=1"
:arka_loop
call :rotate_log
call :arka_once >>"%KT_LOG%" 2>&1
set "ARKA_EXIT=%errorlevel%"
if "%ARKA_EXIT%"=="75" (
  >>"%KT_LOG%" echo Baska bir kopru zaten calisiyor; 60 sn sonra tekrar denenecek.
  ping -n 61 127.0.0.1 >nul
  goto :arka_loop
)
>>"%KT_LOG%" echo Kopru durdu (kod %ARKA_EXIT%). 15 saniye sonra yeniden baslatilacak...
ping -n 16 127.0.0.1 >nul
goto :arka_loop

:arka_once
echo.
echo ================ %date% %time% Kopru baslatiliyor (arka plan) ================
set "NODE_EXE="
if exist "%KT_NODE_FILE%" set /p NODE_EXE=<"%KT_NODE_FILE%"
if defined NODE_EXE if not exist "%NODE_EXE%" set "NODE_EXE="
if not defined NODE_EXE call :find_node
if not defined NODE_EXE (
  echo HATA: Node.js bulunamadi. baslat.bat dosyasini cift tiklayarak tekrar kurun.
  exit /b 1
)
for %%d in ("%NODE_EXE%") do set "NODE_DIR=%%~dpd"
set "PATH=%NODE_DIR%;%PATH%"
set "NPM_CMD=%NODE_DIR%npm.cmd"
set "KT_MODE=SYNC"
call :run_ps
if not exist "%KT_BRIDGE%\index.mjs" (
  echo HATA: Proje dosyalari yok ve indirilemedi.
  exit /b 1
)
call :ensure_deps
if errorlevel 1 (
  echo HATA: Paketler yuklenemedi.
  exit /b 1
)
pushd "%KT_BRIDGE%"
"%NODE_EXE%" "%KT_BRIDGE%\index.mjs"
set "RUN_EXIT=%errorlevel%"
popd
exit /b %RUN_EXIT%

rem ------------------------------------------------------------ Yardimci
:rotate_log
if not exist "%KT_LOG%" exit /b 0
for %%F in ("%KT_LOG%") do if %%~zF GTR 5242880 move /y "%KT_LOG%" "%KT_LOG_OLD%" >nul 2>nul
exit /b 0

rem package-lock.json (yoksa package.json) degismediyse ve paketler varsa npm atlanir.
:ensure_deps
set "KT_MODE=DEPSCHECK"
call :run_ps
if not errorlevel 1 exit /b 0
echo Gerekli paketler yukleniyor (ilk seferde 1-3 dakika)...
pushd "%KT_BRIDGE%"
call "%NPM_CMD%" install --omit=dev --no-audit --no-fund
set "NPM_EXIT=%errorlevel%"
popd
if "%NPM_EXIT%"=="0" (
  set "KT_MODE=DEPSSAVE"
  call :run_ps
  exit /b 0
)
if exist "%KT_BRIDGE%\node_modules\@whiskeysockets\baileys\package.json" if exist "%KT_BRIDGE%\node_modules\sharp\package.json" (
  echo UYARI: Paketler guncellenemedi; mevcut paketlerle devam ediliyor.
  exit /b 0
)
exit /b 1

:find_node
set "NODE_EXE="
for /f "delims=" %%i in ('where node 2^>nul') do if not defined NODE_EXE set "NODE_EXE=%%i"
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE_EXE exit /b 0
"%NODE_EXE%" -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)" >nul 2>nul
if errorlevel 1 (
  echo Bulunan Node.js surumu cok eski; guncel surum kurulacak.
  set "NODE_EXE="
)
exit /b 0

rem Bu dosyanin sonundaki PowerShell bolumunu calistirir (KT_MODE ile mod secilir).
rem Cikis kodu PowerShell'in cikis kodudur.
:run_ps
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:KT_SELF); $i=$t.IndexOf(('#KT_PS'+'_BEGIN'),[StringComparison]::Ordinal); Invoke-Expression $t.Substring($i)"
exit /b %errorlevel%

rem Asagisi cmd tarafindan hic calistirilmaz (yukaridaki :run_ps ile okunur).
exit /b 0

#KT_PS_BEGIN
# ---------------------------------------------------------------------------
# PowerShell bolumu. Modlar:
#   SYNC      surum kontrolu + guvenli guncelleme
#   DEPSCHECK paket ozeti kontrolu (0=atla, 3=npm install gerekli)
#   DEPSSAVE  npm sonrasi ozeti kaydet
#   STOP      arka plan gorevini ve calisan tum kopru sureclerini durdur
#   TASKREG   Gorev Zamanlayici kaydi (acilista SYSTEM ile, penceresiz)
#   TASKUNREG Gorev Zamanlayici kaydini sil
#   TASKCHECK gorev calisiyor mu (0=evet)
# ---------------------------------------------------------------------------
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }

$base     = $env:KT_BASE
$app      = $env:KT_APP
$bridge   = $env:KT_BRIDGE
$taskName = $env:KT_TASK
$verFile  = Join-Path $base '.kt-version'
$depFile  = Join-Path $base '.kt-deps-hash'
$preserve = Join-Path $base 'kt-preserve'
$appOld   = $app + '.eski'
$keep     = @('wa-auth', 'node_modules', '.env')

function Get-RemoteSha {
    try {
        $r = Invoke-RestMethod -Uri 'https://api.github.com/repos/Abprax/klinik-takip/commits/main' -UserAgent 'KlinikTakipBridge' -TimeoutSec 15
        $s = [string]$r.sha
        if ($s -match '^[0-9a-fA-F]{40}$') { return $s.ToLower() }
    } catch { }
    return $null
}

# kt-preserve icindeki ogeleri kopru klasorune geri tasir (var olani ezmez, hicbir seyi silmez).
# Hepsi geri tasindiysa ve klasor bosaldiysa $true doner.
function Restore-Preserved {
    if (-not (Test-Path -LiteralPath $preserve)) { return $true }
    if (-not (Test-Path -LiteralPath $bridge)) { return $false }
    foreach ($n in $keep) {
        $s = Join-Path $preserve $n
        $d = Join-Path $bridge $n
        if ((Test-Path -LiteralPath $s) -and -not (Test-Path -LiteralPath $d)) {
            Move-Item -LiteralPath $s -Destination $d
        }
    }
    if (@(Get-ChildItem -LiteralPath $preserve -Force).Count -eq 0) {
        Remove-Item -LiteralPath $preserve -Force
        return $true
    }
    return $false
}

function Remove-Quiet([string]$p) {
    try { if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Recurse -Force } } catch { }
}

function Update-Project([string]$newSha) {
    $zip   = Join-Path $base 'kt-indir.zip'
    $tmp   = Join-Path $base 'kt-indir'
    $stamp = Get-Date -Format 'yyyyMMddHHmmss'

    Remove-Quiet $zip
    Remove-Quiet $tmp
    Invoke-WebRequest -Uri $env:KT_ZIP -OutFile $zip -UseBasicParsing -TimeoutSec 60
    Expand-Archive -LiteralPath $zip -DestinationPath $tmp -Force
    $src = Get-ChildItem -LiteralPath $tmp -Directory | Select-Object -First 1
    if (-not $src -or -not (Test-Path -LiteralPath (Join-Path $src.FullName 'whatsapp-bridge\index.mjs'))) {
        throw 'Indirilen paket gecersiz (whatsapp-bridge\index.mjs yok).'
    }

    try {
        # 1) QR oturumu, paketler ve .env guvenli yere alinir
        if (Test-Path -LiteralPath $bridge) {
            if (-not (Test-Path -LiteralPath $preserve)) { New-Item -ItemType Directory -Path $preserve | Out-Null }
            foreach ($n in $keep) {
                $s = Join-Path $bridge $n
                $d = Join-Path $preserve $n
                if (Test-Path -LiteralPath $s) {
                    if (Test-Path -LiteralPath $d) {
                        # Onceki yarim kalmis guncellemeden kalan: wa-auth/.env asla silinmez, yedek adiyla saklanir
                        if ($n -eq 'node_modules') { Remove-Item -LiteralPath $d -Recurse -Force }
                        else { Rename-Item -LiteralPath $d -NewName ($n + '.eski-' + $stamp) }
                    }
                    Move-Item -LiteralPath $s -Destination $d
                }
            }
        }

        # 2) Eski klasor kenara alinir, yeni klasor yerine konur
        try {
            Remove-Quiet $appOld
            if (Test-Path -LiteralPath $app) { Rename-Item -LiteralPath $app -NewName (Split-Path $appOld -Leaf) }
            Move-Item -LiteralPath $src.FullName -Destination $app
        } catch {
            if (-not (Test-Path -LiteralPath $app) -and (Test-Path -LiteralPath $appOld)) {
                Rename-Item -LiteralPath $appOld -NewName (Split-Path $app -Leaf)
            }
            throw
        }

        # 3) Korunan ogeler yeni klasore geri konur
        if (-not (Restore-Preserved)) {
            throw 'Korunan ogeler (wa-auth/node_modules/.env) tam geri yuklenemedi; kt-preserve klasoru korundu.'
        }
    } catch {
        # Hata: korunanlari (varsa) geri koymayi dene; kt-preserve ASLA silinmez
        try { [void](Restore-Preserved) } catch { }
        throw
    }

    Remove-Quiet $appOld
    Remove-Quiet $zip
    Remove-Quiet $tmp
    if ($newSha) { Set-Content -LiteralPath $verFile -Value $newSha -Encoding ASCII }
    elseif (Test-Path -LiteralPath $verFile) { Remove-Quiet $verFile }
}

function Get-DepsHash {
    $f = Join-Path $bridge 'package-lock.json'
    if (-not (Test-Path -LiteralPath $f)) { $f = Join-Path $bridge 'package.json' }
    if (-not (Test-Path -LiteralPath $f)) { return '' }
    return (Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash
}

$mode = $env:KT_MODE

if ($mode -eq 'SYNC') {
    # Onceki yarim kalmis guncellemeden kurtarma
    try {
        if (-not (Test-Path -LiteralPath $app) -and (Test-Path -LiteralPath $appOld)) {
            Rename-Item -LiteralPath $appOld -NewName (Split-Path $app -Leaf)
        }
        [void](Restore-Preserved)
    } catch {
        Write-Host ('UYARI: Onceki guncellemeden kalan dosyalar geri yuklenemedi: ' + $_.Exception.Message)
    }

    $hasIndex  = Test-Path -LiteralPath (Join-Path $bridge 'index.mjs')
    $hasWorker = Test-Path -LiteralPath (Join-Path $bridge 'reminderWorker.mjs')
    $complete  = $hasIndex -and $hasWorker

    $remote = Get-RemoteSha
    $local = ''
    if (Test-Path -LiteralPath $verFile) {
        try { $local = (Get-Content -LiteralPath $verFile -Raw).Trim() } catch { $local = '' }
    }

    if ($complete -and $remote -and ($remote -eq $local)) {
        Write-Host 'Proje guncel.'
        exit 0
    }
    if ($complete -and -not $remote) {
        Write-Host 'UYARI: GitHub surum bilgisine ulasilamadi; mevcut yerel surum ile devam ediliyor.'
        exit 0
    }

    if ($hasIndex) { Write-Host 'Yeni surum bulundu, guncelleniyor (WhatsApp oturumu korunur)...' }
    else { Write-Host "Proje dosyalari GitHub'dan indiriliyor..." }

    try {
        Update-Project $remote
        exit 0
    } catch {
        Remove-Quiet (Join-Path $base 'kt-indir.zip')
        Remove-Quiet (Join-Path $base 'kt-indir')
        if (Test-Path -LiteralPath (Join-Path $bridge 'index.mjs')) {
            Write-Host ('UYARI: Guncelleme yapilamadi (' + $_.Exception.Message + '); mevcut yerel surum ile devam ediliyor.')
            exit 0
        }
        Write-Host ('HATA: ' + $_.Exception.Message)
        exit 2
    }
}

if ($mode -eq 'DEPSCHECK') {
    try {
        $modsOk = (Test-Path -LiteralPath (Join-Path $bridge 'node_modules\@whiskeysockets\baileys\package.json')) -and
                  (Test-Path -LiteralPath (Join-Path $bridge 'node_modules\sharp\package.json'))
        $saved = ''
        if (Test-Path -LiteralPath $depFile) { $saved = (Get-Content -LiteralPath $depFile -Raw).Trim() }
        $cur = Get-DepsHash
        if ($modsOk -and $cur -and ($cur -eq $saved)) { exit 0 }
    } catch { }
    exit 3
}

if ($mode -eq 'DEPSSAVE') {
    try {
        $cur = Get-DepsHash
        if ($cur) { Set-Content -LiteralPath $depFile -Value $cur -Encoding ASCII }
    } catch { }
    exit 0
}

if ($mode -eq 'STOP') {
    $ErrorActionPreference = 'Continue'
    try {
        if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
            Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
        }
    } catch { }

    # Bu pencerenin kendi surec zinciri (cmd -> powershell) korunur.
    $all = @(Get-CimInstance Win32_Process)
    $byId = @{}
    foreach ($p in $all) { $byId[[int]$p.ProcessId] = $p }
    $mine = New-Object 'System.Collections.Generic.HashSet[int]'
    $cur = [int]$PID
    for ($g = 0; $g -lt 20 -and $byId.ContainsKey($cur); $g++) {
        if (-not $mine.Add($cur)) { break }
        $cur = [int]$byId[$cur].ParentProcessId
    }

    # Once yeniden baslatma donguleri (eski/yeni baslat.bat), sonra node kopru surecleri.
    $loops = @($all | Where-Object { $_.Name -eq 'cmd.exe' -and [string]$_.CommandLine -match 'baslat\.bat' -and -not $mine.Contains([int]$_.ProcessId) })
    $nodes = @($all | Where-Object { $_.Name -eq 'node.exe' -and [string]$_.CommandLine -match 'index\.mjs' })
    $count = 0
    foreach ($p in ($loops + $nodes)) {
        try { Stop-Process -Id $p.ProcessId -Force -ErrorAction Stop; $count++ } catch { }
    }
    if ($count -gt 0) {
        Write-Host ('Durdurulan kopru sureci: ' + $count)
        Start-Sleep -Seconds 3
    }
    exit 0
}

if ($mode -eq 'TASKREG') {
    try {
        $cmdExe = Join-Path $env:SystemRoot 'System32\cmd.exe'
        $arg = '/c ""' + $env:KT_SELF + '" /arka"'
        $action = New-ScheduledTaskAction -Execute $cmdExe -Argument $arg -WorkingDirectory $base
        # Acilis + oturum acma + 5 dk'da bir kontrol. Windows Hizli Baslatma acikken "Kapat"tan sonra
        # AtStartup tetiklenmez; diger iki tetikleyici bunu telafi eder. IgnoreNew + tek-ornek kilidi
        # sayesinde kopru zaten calisiyorsa yeni bir kopya baslamaz.
        $tBoot = New-ScheduledTaskTrigger -AtStartup
        $tBoot.Delay = 'PT30S'
        $tLogon = New-ScheduledTaskTrigger -AtLogOn
        $tLogon.Delay = 'PT30S'
        $tRepeat = New-ScheduledTaskTrigger -Once -At ((Get-Date).Date.AddMinutes(1)) -RepetitionInterval (New-TimeSpan -Minutes 5)
        $trigger = @($tBoot, $tLogon, $tRepeat)
        $principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
        $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
            -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
            -MultipleInstances IgnoreNew
        Register-ScheduledTask -TaskName $taskName -Description 'Klinik Takip WhatsApp Koprusu (film + randevu hatirlatma). Bilgisayar acilinca arka planda baslar.' `
            -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
        exit 0
    } catch {
        Write-Host ('HATA: ' + $_.Exception.Message)
        exit 4
    }
}

if ($mode -eq 'TASKUNREG') {
    try {
        if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
            Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
        }
    } catch { Write-Host ('UYARI: ' + $_.Exception.Message) }
    exit 0
}

if ($mode -eq 'TASKCHECK') {
    for ($i = 0; $i -lt 10; $i++) {
        try {
            $t = Get-ScheduledTask -TaskName $taskName -ErrorAction Stop
            if ([string]$t.State -eq 'Running') { exit 0 }
        } catch { }
        Start-Sleep -Seconds 1
    }
    exit 1
}

exit 0
