@echo off
setlocal
cd /d "%~dp0"
title JARVIS

set "PY=python"
where py >nul 2>nul && set "PY=py -3"

if not exist ".venv\Scripts\python.exe" (
  echo Setting up JARVIS for the first time. This takes a minute or two...
  %PY% -m venv .venv
)
if not exist ".venv\Scripts\python.exe" goto nopython

".venv\Scripts\python.exe" -m pip install --quiet --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto noinstall

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo Notepad is opening. Paste your Gemini key after GEMINI_API_KEY= then save and close it.
  start /wait notepad ".env"
)

".venv\Scripts\python.exe" -m server.main
pause
exit /b

:nopython
echo.
echo Python was not found. Install it from https://www.python.org/downloads/
echo and tick "Add python.exe to PATH" on the first screen. Then run start.bat again.
pause
exit /b 1

:noinstall
echo.
echo The packages could not be installed. Check your internet connection and run start.bat again.
pause
exit /b 1
