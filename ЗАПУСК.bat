@echo off
chcp 65001 >nul
title Poshla Voznya
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
node start.mjs
pause
exit /b
:nonode
echo Node.js is not installed. Install the LTS version from https://nodejs.org and run this file again.
start "" https://nodejs.org
pause
