@echo off
cd /d "%~dp0"
setlocal
set STATE_TABLE=
set BEDROCK_MODEL=
set DEMO_KEY=
set BIND=127.0.0.1
where py >nul 2>&1
if errorlevel 1 (
  python app.py
) else (
  py -3 app.py
)
pause
