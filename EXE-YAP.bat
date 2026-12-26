@echo off
cd /d "%~dp0"
call npm install
call npm run build
echo Kurulum dosyasi "dist" klasorunde.
pause
