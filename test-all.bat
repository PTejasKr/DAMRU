@echo off
REM Double-click this file, or run it from Command Prompt, to run every test suite.
REM It bypasses PowerShell's execution policy for this one script only.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0test-all.ps1" %*
set EXITCODE=%ERRORLEVEL%
echo.
if not "%EXITCODE%"=="0" echo Some suites failed. Scroll up for details.
if not "%DAMRU_NO_PAUSE%"=="1" pause
exit /b %EXITCODE%
