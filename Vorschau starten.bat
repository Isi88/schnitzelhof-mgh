@echo off
chcp 65001 >nul
title Schnitzelhof Vorschau
cd /d "%~dp0"
set PY=
if exist "C:\Users\Marcus Israel\Kiro\.venv\Scripts\python.exe" set PY="C:\Users\Marcus Israel\Kiro\.venv\Scripts\python.exe"
if not defined PY where python >nul 2>nul && set PY=python
if not defined PY where py >nul 2>nul && set PY=py
if not defined PY (
  echo Python wurde nicht gefunden. Bitte Python installieren oder die Seite auf einen Webspace laden.
  pause
  exit /b 1
)
echo.
echo  Schnitzelhof-Vorschau laeuft auf  http://localhost:8000
echo  Dieses Fenster offen lassen. Zum Beenden: Fenster schliessen.
echo.
start "" http://localhost:8000
%PY% -m http.server 8000 --bind 127.0.0.1