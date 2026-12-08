@echo off
rem ======================================================================
rem  Klinik Takip - WhatsApp Film Koprusu (Panoramik PC tek dosya kurulum)
rem  Bu dosyayi .env ile birlikte herhangi bir klasore koyup cift tiklayin.
rem  Ilk calistirmada: Node.js kurar, proje dosyalarini indirir, paketleri
rem  yukler, Windows acilisina ekler ve kopruyu baslatir.
rem ======================================================================
setlocal EnableExtensions
chcp 65001 >nul
title Klinik Takip - WhatsApp Film Koprusu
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
if exist "%KT_BRIDGE%\index.mjs" goto :app_ok
echo [2/4] Proje dosyalari GitHub'dan indiriliyor...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol='Tls12'; $zip=Join-Path $env:KT_BASE 'kt-indir.zip'; $tmp=Join-Path $env:KT_BASE 'kt-indir'; Invoke-WebRequest $env:KT_ZIP -OutFile $zip -UseBasicParsing; if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }; Expand-Archive -Path $zip -DestinationPath $tmp -Force; $src=Get-ChildItem $tmp -Directory | Select-Object -First 1; if (Test-Path $env:KT_APP) { Remove-Item $env:KT_APP -Recurse -Force }; Move-Item $src.FullName $env:KT_APP; Remove-Item $zip -Force; Remove-Item $tmp -Recurse -Force"
if exist "%KT_BRIDGE%\index.mjs" goto :app_ok
echo HATA: Proje dosyalari indirilemedi. Internet baglantisini kontrol edip tekrar deneyin.
pause
exit /b 1
:app_ok
echo [2/4] Proje dosyalari hazir.

rem ------------------------------------------------------------ 3) Paketler
if exist "%KT_BRIDGE%\node_modules\@whiskeysockets\baileys\package.json" if exist "%KT_BRIDGE%\node_modules\sharp\package.json" goto :deps_ok
echo [3/4] Gerekli paketler yukleniyor (ilk seferde 1-3 dakika)...
pushd "%KT_BRIDGE%"
call "%NPM_CMD%" install --omit=dev --no-audit --no-fund
set "NPM_EXIT=%errorlevel%"
popd
if "%NPM_EXIT%"=="0" goto :deps_ok
echo HATA: Paketler yuklenemedi. Internet baglantisini kontrol edip tekrar deneyin.
pause
exit /b 1
:deps_ok
echo [3/4] Paketler hazir.

rem -------------------------------------- 4) Windows acilisi + uyku ayari
if defined KT_TEST goto :startup_ok
if exist "%STARTUP_LNK%" goto :startup_ok
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:STARTUP_LNK); $s.TargetPath=$env:KT_SELF; $s.WorkingDirectory=$env:KT_BASE; $s.WindowStyle=7; $s.Description='Klinik Takip WhatsApp Film Koprusu'; $s.Save()"
if exist "%STARTUP_LNK%" echo [4/4] Bilgisayar acildiginda kopru otomatik baslayacak.
rem Fis takiliyken bilgisayarin uykuya gecmesini kapat (kopru surekli calismali).
powercfg /change standby-timeout-ac 0 >nul 2>nul
:startup_ok

rem ------------------------------------------------------------ Calistir
:run
echo.
echo ================================================================
echo  Klinik Takip WhatsApp Film Koprusu calisiyor.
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
