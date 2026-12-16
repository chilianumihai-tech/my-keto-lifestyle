@echo off
cd /d "%~dp0"
echo My Keto Lifestyle - deschide http://localhost:8080/ in Edge sau Chrome.
echo Opreste serverul cu Ctrl+C.
where py >nul 2>nul
if %errorlevel%==0 (py -m http.server 8080 --bind 127.0.0.1) else (python -m http.server 8080 --bind 127.0.0.1)
pause
