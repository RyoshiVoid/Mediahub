@echo off
setlocal
cd /d "%~dp0"
title Media Hub
rem First start: downloads PHP and ffmpeg into bin\ (about 200 MB, once). After that it just starts.

if not exist "bin" mkdir bin
if not exist "bin\php.exe" (
  echo Downloading PHP ...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest 'https://windows.php.net/downloads/releases/latest/php-8.3-nts-Win32-vs16-x64-latest.zip' -OutFile php.zip; Expand-Archive php.zip -DestinationPath bin -Force; Remove-Item php.zip"
  if not exist "bin\php.exe" ( echo Could not download PHP. Check your internet and run this again. & pause & exit /b 1 )
  powershell -NoProfile -ExecutionPolicy Bypass -Command "(Get-Content bin\php.ini-development) -replace ';extension_dir = \"ext\"','extension_dir = \"ext\"' -replace ';extension=(pdo_sqlite|sqlite3|zip|gd|mbstring|fileinfo|curl|openssl)','extension=$1' | Set-Content bin\php.ini"
)

if not exist "bin\ffmpeg.exe" (
  echo Downloading ffmpeg ...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip' -OutFile ff.zip; Expand-Archive ff.zip -DestinationPath ff -Force; Copy-Item ff\*\bin\ffmpeg.exe,ff\*\bin\ffprobe.exe bin\ ; Remove-Item ff.zip; Remove-Item ff -Recurse"
  if not exist "bin\ffmpeg.exe" echo ffmpeg download failed: videos still play, but thumbnails and conversions will not work.
)

set PORT=8080
if not "%~1"=="" set PORT=%~1
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do set IP=%%a
echo.
echo   Media Hub is running.   On this PC:  http://localhost:%PORT%
echo   Friends on your network:  http://%IP: =%:%PORT%
echo   Close this window to stop it.
echo.
start "" "http://localhost:%PORT%"
bin\php.exe -c bin\php.ini -d opcache.enable_cli=1 -S 0.0.0.0:%PORT% -t . router.php
pause
