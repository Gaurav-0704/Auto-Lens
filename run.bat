@echo off
REM AutoLens launcher (Windows). Prefers py -3.11 if installed,
REM otherwise falls back to whatever `python` resolves to.
REM Owner: Navatej Reddy Muddam

where py >nul 2>&1
if %ERRORLEVEL%==0 (
    py -3.11 "%~dp0run.py" %*
    if %ERRORLEVEL% NEQ 0 py "%~dp0run.py" %*
) else (
    python "%~dp0run.py" %*
)
