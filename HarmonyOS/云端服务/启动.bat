@echo off
chcp 65001 >nul
cd /d "%~dp0"
node server.js 8080
pause
