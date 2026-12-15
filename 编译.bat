@echo off
chcp 65001 >nul
cd /d "%~dp0"
node "编译器.js" %*
if errorlevel 1 pause
pause
