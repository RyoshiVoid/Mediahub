@echo off
setlocal
cd /d "%~dp0"
title Media Hub
rem First start: downloads PHP, ffmpeg and cwebp into bin\ (about 200 MB, once). After that it just starts.

if not exist "bin" mkdir bin

rem 1. PHP: our own in bin\, else the computer's, else ask
if exist "bin\php.exe" goto own_php
php -r "foreach(['pdo_sqlite','mbstring'] as $e) if(!extension_loaded($e)) exit(1);" >nul 2>&1
if not errorlevel 1 ( set "PHP=php" & echo Using this computer's PHP. & goto ffmpeg )
set "A="
set /p "A=A PHP with SQLite and mbstring support was not found. Download it into bin\? [y/N] "
if /i not "%A%"=="y" ( echo PHP is needed. & pause & exit /b 1 )
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest 'https://windows.php.net/downloads/releases/latest/php-8.3-nts-Win32-vs16-x64-latest.zip' -OutFile php.zip; Expand-Archive php.zip -DestinationPath bin -Force; Remove-Item php.zip"
if not exist "bin\php.exe" ( echo Could not download PHP. & pause & exit /b 1 )
powershell -NoProfile -ExecutionPolicy Bypass -Command "(Get-Content bin\php.ini-development) -replace ';extension_dir = \"ext\"','extension_dir = \"ext\"' -replace ';extension=(pdo_sqlite|mbstring|zip|gd)','extension=$1' | Set-Content bin\php.ini"
:own_php
set "PHP=bin\php.exe -c bin\php.ini"

:ffmpeg
if exist "bin\ffmpeg.exe" if exist "bin\ffprobe.exe" goto check_age
if exist "Video\tools\ffmpeg\ffprobe.exe" goto cwebp
if exist "C:\ffmpeg\bin\ffprobe.exe" goto cwebp
where ffmpeg >nul 2>&1 && where ffprobe >nul 2>&1 && goto cwebp
set "A="
set /p "A=ffmpeg / ffprobe were not found. Download them into bin\? [y/N] "
if /i "%A%"=="y" goto get_ff
echo Without ffmpeg, thumbnails and conversions will not work.
goto cwebp

:check_age
rem our own copy: ask again 30 days after the last download or answer
if not exist "bin\ffmpeg.stamp" ( echo.>"bin\ffmpeg.stamp" & goto cwebp )
powershell -NoProfile -Command "if (((Get-Date) - (Get-Item 'bin\ffmpeg.stamp').LastWriteTime).TotalDays -ge 30) { exit 1 }"
if not errorlevel 1 goto cwebp
set "A="
set /p "A=Your ffmpeg is a month old or more. Download the latest build? [y/N] "
if /i "%A%"=="y" goto get_ff
echo.>"bin\ffmpeg.stamp"
goto cwebp

:get_ff
echo Downloading ffmpeg ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip' -OutFile ff.zip; Expand-Archive ff.zip -DestinationPath ff -Force; Copy-Item ff\*\bin\ffmpeg.exe,ff\*\bin\ffprobe.exe bin\ ; Remove-Item ff.zip; Remove-Item ff -Recurse"
if exist "bin\ffmpeg.exe" echo.>"bin\ffmpeg.stamp"

:cwebp
rem 3. cwebp (WebP tools): fast covers, page thumbnails, avatars and data-saver copies; PHP GD stays as fallback
if defined MEDIAHUB_CWEBP goto run
if exist "bin\cwebp.exe" goto run
where cwebp >nul 2>&1 && goto run
set "A="
set /p "A=cwebp was not found. Download it into bin\? [y/N] "
if /i "%A%"=="y" goto get_cwebp
echo Without cwebp, PHP GD is used as fallback for covers, thumbnails and avatars.
goto run

:get_cwebp
echo Downloading cwebp ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest 'https://storage.googleapis.com/downloads.webmproject.org/releases/webp/libwebp-1.6.0-windows-x64.zip' -OutFile 'bin\cwebp.zip'; if(Test-Path 'bin\cwebp-tmp'){Remove-Item 'bin\cwebp-tmp' -Recurse -Force}; Expand-Archive 'bin\cwebp.zip' -DestinationPath 'bin\cwebp-tmp' -Force; $f=Get-ChildItem 'bin\cwebp-tmp' -Recurse -Filter cwebp.exe | Select-Object -First 1; if($f){Copy-Item $f.FullName 'bin\cwebp.exe' -Force}; Remove-Item 'bin\cwebp.zip' -Force -ErrorAction SilentlyContinue; Remove-Item 'bin\cwebp-tmp' -Recurse -Force -ErrorAction SilentlyContinue"
if not exist "bin\cwebp.exe" echo cwebp download failed, PHP GD will be used as the fallback.
goto run

:run
call :read_port_conf
set "ENV_PORT=%PORT%"
set "CLI_PORT="
set "FORCE_CHANGE=0"
if /i "%~1"=="--change-port" set "FORCE_CHANGE=1"
if /i "%~1"=="--reset-port" set "FORCE_CHANGE=1"
if "%FORCE_CHANGE%"=="1" goto run_args_done
set "CLI_PORT=%~1"
:run_args_done
set "DEFAULT_PORT=8080"
if not defined SAVED_PORT goto port_defaults_ready
set "INPUT=%SAVED_PORT%"
call :normalize_port
if errorlevel 1 goto saved_port_invalid
set "DEFAULT_PORT=%PORT%"
goto port_defaults_ready
:saved_port_invalid
set "SAVED_PORT="
set "ASK_EVERY=1"
:port_defaults_ready
if "%FORCE_CHANGE%"=="1" goto port_force_change
if not "%CLI_PORT%"=="" goto port_explicit_arg
if not "%ENV_PORT%"=="" goto port_explicit_env
if "%ASK_EVERY%"=="0" goto port_saved
goto port_prompt_new
:port_force_change
set "DEF=%DEFAULT_PORT%"
goto port_prompt_with_check
:port_explicit_arg
set "INPUT=%CLI_PORT%"
goto port_explicit_check
:port_explicit_env
set "INPUT=%ENV_PORT%"
:port_explicit_check
call :normalize_port
if errorlevel 1 goto port_invalid
call :port_in_use %PORT%
if errorlevel 1 goto port_use_ready
echo Port %PORT% is already in use.
set "DEF=%PORT%"
if %PORT% lss 65535 set /a DEF=PORT+1
call :ask_port
goto port_use_ready
:port_invalid
echo Invalid port "%INPUT%". Use a number from 1 to 65535.
pause
exit /b 1
:port_saved
set "PORT=%DEFAULT_PORT%"
call :port_in_use %PORT%
if errorlevel 1 goto port_use_ready
echo Saved port %PORT% is already in use.
set "DEF=%PORT%"
if %PORT% lss 65535 set /a DEF=PORT+1
goto port_ask_and_save
:port_prompt_new
set "DEF=%DEFAULT_PORT%"
:port_prompt_with_check
call :port_in_use %DEF%
if errorlevel 1 goto port_ask_and_save
echo Port %DEF% is already in use.
if %DEF% lss 65535 set /a DEF=DEF+1
:port_ask_and_save
call :ask_port
call :ask_port_mode
goto port_use_ready
:port_use_ready
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do set IP=%%a
echo.
echo   Media Hub is running.   On this PC:  http://localhost:%PORT%
echo   Friends on your network:  http://%IP: =%:%PORT%
echo   Close this window to stop it.
echo.
start "" "http://localhost:%PORT%"
%PHP% -d opcache.enable_cli=1 -S 0.0.0.0:%PORT% -t . router.php
pause
exit /b 0

:read_port_conf
set "SAVED_PORT="
set "ASK_EVERY=1"
if not exist "bin\.run-port" exit /b 0
for /f "usebackq tokens=1,* delims==" %%A in ("bin\.run-port") do (
  if /i "%%A"=="port" set "SAVED_PORT=%%B"
  if /i "%%A"=="ask" set "ASK_EVERY=%%B"
)
exit /b 0

:normalize_port
rem Reads INPUT, sets PORT; errorlevel 1 when invalid.
setlocal EnableDelayedExpansion
if not defined INPUT exit /b 1
set "N="
set /a "N=!INPUT!" 2>nul
if errorlevel 1 exit /b 1
if not "!N!"=="!INPUT!" exit /b 1
if !N! lss 1 exit /b 1
if !N! gtr 65535 exit /b 1
endlocal & set "PORT=%INPUT%"
exit /b 0

:port_in_use
rem Locale-independent: match the local address ending in :port and foreign port 0.
for /f "tokens=1-4" %%A in ('netstat -ano -p tcp 2^>nul') do (
  if /i "%%A"=="TCP" (
    echo %%B| findstr /R ":%~1$" >nul
    if not errorlevel 1 (
      echo %%C| findstr /R ":0$" >nul
      if not errorlevel 1 exit /b 0
    )
  )
)
exit /b 1

:ask_port
:ask_port_loop
set "INPUT="
set /p "INPUT=Port to host Media Hub on [%DEF%]: "
if not defined INPUT set "INPUT=%DEF%"
call :normalize_port
if errorlevel 1 (
  echo Enter a port number from 1 to 65535.
  goto ask_port_loop
)
call :port_in_use %PORT%
if errorlevel 1 exit /b 0
echo Port %PORT% is already in use.
if %PORT% lss 65535 set /a DEF=PORT+1
goto ask_port_loop

:ask_port_mode
set "MODE="
set /p "MODE=Ask for the port every run, or only this time (remember %PORT%)? [e]very run / [o]nly this time: "
if not defined MODE set "MODE=o"
if /i "%MODE:~0,1%"=="e" goto port_mode_every
if /i "%MODE:~0,1%"=="o" goto port_mode_once
echo Answer e (ask every run) or o (only this time).
goto ask_port_mode
:port_mode_every
call :save_port_conf %PORT% 1
echo Will ask for the port next run (default %PORT%).
exit /b 0
:port_mode_once
call :save_port_conf %PORT% 0
echo Using port %PORT% on future runs without asking.
exit /b 0

:save_port_conf
(
  echo port=%1
  echo ask=%2
) > "bin\.run-port"
if errorlevel 1 echo Could not save bin\.run-port; the port question will be asked again next time.
exit /b 0
