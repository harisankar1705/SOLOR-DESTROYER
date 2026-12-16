@echo off
title EARTH: Venom Vanguard 3D Game Server
cd /d "%~dp0"
echo Starting EARTH: Venom Vanguard 3D Server at http://127.0.0.1:3080 ...
start "" http://127.0.0.1:3080
node server.js
pause
