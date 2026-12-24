@echo off
setlocal
cd /d "%~dp0"
title Media Hub
rem First start: downloads PHP and ffmpeg into bin\ (about 200 MB, once). After that it just starts.

if not exist "bin" mkdir bin

rem 1. PHP: our own in bin\, else the computer's, else ask
if exist "bin\php.exe" goto own_php
php -r "foreach(['pdo_sqlite','zip','mbstring','gd'] as $e) if(!extension_loaded($e)) exit(1);" >nul 2>&1
if not errorlevel 1 ( set "PHP=php" & echo Using this computer's PHP. & goto ffmpeg )
set "A="
set /p "A=PHP was not found. Download it into bin\? [y/N] "
if /i not "%A%"=="y" ( echo PHP is needed. & pause & exit /b 1 )
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest 'https://windows.php.net/downloads/releases/latest/php-8.3-nts-Win32-vs16-x64-latest.zip' -OutFile php.zip; Expand-Archive php.zip -DestinationPath bin -Force; Remove-Item php.zip"
if not exist "bin\php.exe" ( echo Could not download PHP. & pause & exit /b 1 )
powershell -NoProfile -ExecutionPolicy Bypass -Command "(Get-Content bin\php.ini-development) -replace ';extension_dir = \"ext\"','extension_dir = \"ext\"' -replace ';extension=(pdo_sqlite|sqlite3|zip|gd|mbstring|fileinfo|curl|openssl)','extension=$1' | Set-Content bin\php.ini"
:own_php
set "PHP=bin\php.exe -c bin\php.ini"

:ffmpeg
if exist "bin\ffmpeg.exe" if exist "bin\ffprobe.exe" goto check_age
if exist "Video\tools\ffmpeg\ffprobe.exe" goto run
if exist "C:\ffmpeg\bin\ffprobe.exe" goto run
where ffmpeg >nul 2>&1 && where ffprobe >nul 2>&1 && goto run
set "A="
set /p "A=ffmpeg / ffprobe were not found. Download them into bin\? [y/N] "
if /i "%A%"=="y" goto get_ff
echo Without ffmpeg, thumbnails and conversions will not work.
goto run

:check_age
rem our own copy: ask again 30 days after the last download or answer
if not exist "bin\ffmpeg.stamp" ( echo.>"bin\ffmpeg.stamp" & goto run )
powershell -NoProfile -Command "if (((Get-Date) - (Get-Item 'bin\ffmpeg.stamp').LastWriteTime).TotalDays -ge 30) { exit 1 }"
if not errorlevel 1 goto run
set "A="
set /p "A=Your ffmpeg is a month old or more. Download the latest build? [y/N] "
if /i "%A%"=="y" goto get_ff
echo.>"bin\ffmpeg.stamp"
goto run

:get_ff
echo Downloading ffmpeg ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip' -OutFile ff.zip; Expand-Archive ff.zip -DestinationPath ff -Force; Copy-Item ff\*\bin\ffmpeg.exe,ff\*\bin\ffprobe.exe bin\ ; Remove-Item ff.zip; Remove-Item ff -Recurse"
if exist "bin\ffmpeg.exe" echo.>"bin\ffmpeg.stamp"

:run
set PORT=8080
if not "%~1"=="" set PORT=%~1
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do set IP=%%a
echo.
echo   Media Hub is running.   On this PC:  http://localhost:%PORT%
echo   Friends on your network:  http://%IP: =%:%PORT%
echo   Close this window to stop it.
echo.
start "" "http://localhost:%PORT%"
%PHP% -d opcache.enable_cli=1 -S 0.0.0.0:%PORT% -t . router.php
pause
