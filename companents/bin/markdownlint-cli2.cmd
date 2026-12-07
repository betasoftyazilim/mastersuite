@echo off
setlocal
call "%APPDATA%\npm\markdownlint-cli2.cmd" %*
exit /b %errorlevel%
