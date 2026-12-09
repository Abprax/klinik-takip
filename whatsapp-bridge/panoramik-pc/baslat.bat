@echo off
rem ======================================================================
rem  Klinik Takip - WhatsApp Koprusu (Film + Randevu Hatirlatma)
rem  Panoramik PC tek dosya kurulum ve otomatik guncelleme.
rem  Bu dosyayi .env ile birlikte herhangi bir klasore koyup cift tiklayin.
rem  Her acilista: Node.js'i kontrol eder (yoksa kurar), GitHub'da yeni
rem  surum varsa projeyi QR oturumunu (wa-auth) silmeden gunceller, yeni
rem  paket gerekiyorsa yukler, Windows acilisina ekler ve kopruyu baslatir.
rem  Internet yoksa mevcut yerel kopya ile calismaya devam eder.
rem ======================================================================
setlocal EnableExtensions
chcp 65001 >nul
title Klinik Takip - WhatsApp Koprusu
cd /d "%~dp0"

set "KT_BASE=%~dp0"
set "KT_SELF=%~f0"
set "KT_APP=%KT_BASE%klinik-takip"
set "KT_BRIDGE=%KT_APP%\whatsapp-bridge"
set "KT_ZIP=https://github.com/Abprax/klinik-takip/archive/refs/heads/main.zip"
set "KLINIK_ENV_FILE=%KT_BASE%.env"
set "STARTUP_LNK=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\Klinik Takip WhatsApp Koprusu.lnk"

if exist "%KLINIK_ENV_FILE%" goto :env_ok
echo HATA: .env dosyasi bu klasorde bulunamadi:
echo   %KT_BASE%
echo baslat.bat ve .env ayni klasorde olmalidir.
pause
exit /b 1
:env_ok

rem ---------------------------------------------------------------- 1) Node.js
call :find_node
if defined NODE_EXE goto :node_ok

echo [1/4] Node.js bulunamadi, kuruluyor. Bu islem birkac dakika surebilir...
where winget >nul 2>nul && winget install --id OpenJS.NodeJS.LTS -e --silent --accept-package-agreements --accept-source-agreements
call :find_node
if defined NODE_EXE goto :node_ok

echo winget ile kurulamadi; Node.js dogrudan nodejs.org adresinden indiriliyor...
echo Yonetici izni penceresi cikarsa "Evet" deyin.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol='Tls12'; $v=(Invoke-RestMethod 'https://nodejs.org/dist/index.json' | Where-Object { $_.lts } | Select-Object -First 1).version; $f=Join-Path $env:PUBLIC ('node-'+$v+'-x64.msi'); Invoke-WebRequest ('https://nodejs.org/dist/'+$v+'/node-'+$v+'-x64.msi') -OutFile $f -UseBasicParsing; Start-Process msiexec.exe -ArgumentList '/i',$f,'/passive','/norestart' -Verb RunAs -Wait; Remove-Item $f -Force"
call :find_node
if defined NODE_EXE goto :node_ok

echo HATA: Node.js kurulamadi. Internet baglantisini kontrol edip bu dosyayi tekrar calistirin.
pause
exit /b 1

:node_ok
for %%d in ("%NODE_EXE%") do set "NODE_DIR=%%~dpd"
set "PATH=%NODE_DIR%;%PATH%"
set "NPM_CMD=%NODE_DIR%npm.cmd"
echo [1/4] Node.js hazir: %NODE_EXE%

rem ------------------------------------------------------- 2) Proje dosyalari
rem Surum kontrolu + guvenli guncelleme (wa-auth / node_modules / .env korunur).
rem Mantik bu dosyanin en altindaki PowerShell bolumunde (KT_MODE=SYNC).
echo [2/4] Proje surumu kontrol ediliyor...
set "KT_MODE=SYNC"
call :run_ps
if exist "%KT_BRIDGE%\index.mjs" goto :app_ok
echo HATA: Proje dosyalari indirilemedi. Internet baglantisini kontrol edip tekrar deneyin.
pause
exit /b 1
:app_ok
echo [2/4] Proje dosyalari hazir.

rem ------------------------------------------------------------ 3) Paketler
rem package-lock.json (yoksa package.json) degismediyse ve paketler varsa atlanir.
set "KT_MODE=DEPSCHECK"
call :run_ps
if not errorlevel 1 goto :deps_ok
echo [3/4] Gerekli paketler yukleniyor (ilk seferde 1-3 dakika)...
pushd "%KT_BRIDGE%"
call "%NPM_CMD%" install --omit=dev --no-audit --no-fund
set "NPM_EXIT=%errorlevel%"
popd
if "%NPM_EXIT%"=="0" goto :deps_save
if exist "%KT_BRIDGE%\node_modules\@whiskeysockets\baileys\package.json" if exist "%KT_BRIDGE%\node_modules\sharp\package.json" goto :deps_warn
echo HATA: Paketler yuklenemedi. Internet baglantisini kontrol edip tekrar deneyin.
pause
exit /b 1
:deps_warn
echo UYARI: Paketler guncellenemedi; mevcut paketlerle devam ediliyor.
goto :deps_ok
:deps_save
set "KT_MODE=DEPSSAVE"
call :run_ps
:deps_ok
echo [3/4] Paketler hazir.

rem -------------------------------------- 4) Windows acilisi + uyku ayari
if defined KT_TEST goto :startup_ok
if exist "%STARTUP_LNK%" goto :startup_ok
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:STARTUP_LNK); $s.TargetPath=$env:KT_SELF; $s.WorkingDirectory=$env:KT_BASE; $s.WindowStyle=7; $s.Description='Klinik Takip WhatsApp Koprusu'; $s.Save()"
if exist "%STARTUP_LNK%" echo [4/4] Bilgisayar acildiginda kopru otomatik baslayacak.
rem Fis takiliyken bilgisayarin uykuya gecmesini kapat (kopru surekli calismali).
powercfg /change standby-timeout-ac 0 >nul 2>nul
:startup_ok

rem ------------------------------------------------------------ Calistir
:run
echo.
echo ================================================================
echo  Klinik Takip WhatsApp Koprusu (Film + Randevu Hatirlatma) calisiyor.
echo  Bu pencereyi KAPATMAYIN (simge durumuna kucultebilirsiniz).
echo ================================================================
pushd "%KT_BRIDGE%"
"%NODE_EXE%" index.mjs
set "RUN_EXIT=%errorlevel%"
popd
if defined KT_TEST exit /b %RUN_EXIT%
echo.
echo Kopru durdu (kod %RUN_EXIT%). 15 saniye sonra yeniden baslatilacak...
timeout /t 15 /nobreak >nul
goto :run

rem ------------------------------------------------------------ Yardimci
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
# PowerShell bolumu. Modlar: SYNC (surum kontrolu + guvenli guncelleme),
# DEPSCHECK (paket ozeti kontrolu: 0=atla, 3=npm install gerekli),
# DEPSSAVE (npm sonrasi ozeti kaydet).
# ---------------------------------------------------------------------------
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }

$base     = $env:KT_BASE
$app      = $env:KT_APP
$bridge   = $env:KT_BRIDGE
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
        Write-Host '[2/4] Proje guncel.'
        exit 0
    }
    if ($complete -and -not $remote) {
        Write-Host 'UYARI: GitHub surum bilgisine ulasilamadi; mevcut yerel surum ile devam ediliyor.'
        exit 0
    }

    if ($hasIndex) { Write-Host '[2/4] Yeni surum bulundu, guncelleniyor (WhatsApp oturumu korunur)...' }
    else { Write-Host "[2/4] Proje dosyalari GitHub'dan indiriliyor..." }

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

exit 0
