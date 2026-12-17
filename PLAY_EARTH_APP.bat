@echo off
title EARTH: Venom Vanguard 3D - Desktop Launcher
cd /d "%~dp0"

echo [EARTH] Checking SQLite ^& Game Server on port 3080...
powershell -NoProfile -Command "try { $c = New-Object Net.Sockets.TcpClient('127.0.0.1', 3080); $c.Close(); exit 0 } catch { exit 1 }"
if %errorlevel% neq 0 (
  echo [EARTH] Starting EARTH 3D Node + SQLite server...
  start "EARTH 3D Server" /min cmd /c "node server.js"
  timeout /t 2 /nobreak >nul
)

set "URL=http://127.0.0.1:3080"

if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app=%URL% --window-size=1440,900
  exit /b 0
)
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --app=%URL% --window-size=1440,900
  exit /b 0
)
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --app=%URL% --window-size=1440,900
  exit /b 0
)
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" --app=%URL% --window-size=1440,900
  exit /b 0
)
if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" (
  start "" "%LocalAppData%\Google\Chrome\Application\chrome.exe" --app=%URL% --window-size=1440,900
  exit /b 0
)

echo [EARTH] Opening %URL% in default browser...
start "" "%URL%"
exit /b 0
