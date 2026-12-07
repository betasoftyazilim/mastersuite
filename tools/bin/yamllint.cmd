@echo off
setlocal
python -m yamllint %*
exit /b %errorlevel%
