@echo off
chcp 65001 >nul
cd /d "%~dp0"

if not exist "node_modules" (
  echo Ilk kurulum yapiliyor, lutfen bekleyin...
  call npm install
)

echo Klinik Takip WhatsApp Film Koprusu baslatiliyor...
node index.mjs
if errorlevel 1 (
  echo.
  echo Program hata ile durdu. Yukaridaki mesaji kontrol edin.
  pause
)
