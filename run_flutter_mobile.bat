@echo off
title OMR QuickGrader - Flutter Mobile App Runner
echo =======================================================
echo   OMR Manager - Flutter Mobile App Runner
echo =======================================================

cd /d "%~dp0flutter_app"

echo Starting Flutter Web on port 8080...
start "" flutter run -d chrome --web-port=8080

echo.
echo Application will launch in Google Chrome with the interactive Mobile App Simulator.
echo You can also open Chrome in standalone mobile dimensions at:
echo http://localhost:8080
echo.
pause
