@echo off
chcp 65001 >nul
setlocal
title DailyClient - Clave de firma (solo una vez)
cd /d "%~dp0"
set "SSL=%ProgramFiles%\Git\usr\bin\openssl.exe"
if not exist "%SSL%" set "SSL=%LocalAppData%\Programs\Git\usr\bin\openssl.exe"
if not exist "%SSL%" (echo Falta Git para Windows: https://git-scm.com/download/win & goto :fin)
set "DIR=%USERPROFILE%\DailyClient-clave"
if exist "%DIR%\stable.private.pem" (echo Ya tienes una clave en "%DIR%". No se crea otra. & goto :abrir)
mkdir "%DIR%" 2>nul
"%SSL%" genpkey -algorithm ed25519 -out "%DIR%\stable.private.pem" || (echo No se pudo crear la clave. & goto :fin)
:abrir
echo.
echo 1. En GitHub crea el secreto  UPDATE_KEY_STABLE
echo 2. Pega TODO el texto del bloc de notas, incluidas las lineas BEGIN y END.
echo 3. Guarda una copia de ese archivo en un sitio seguro. No lo compartas con nadie.
start "" notepad "%DIR%\stable.private.pem"
start "" https://github.com/peeksupport/DailyClient/settings/secrets/actions/new
:fin
echo.
pause
