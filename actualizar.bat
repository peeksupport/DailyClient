@echo off
chcp 65001 >nul
setlocal
title DailyClient - Subir actualizacion
set "REPO=https://github.com/peeksupport/DailyClient.git"
set "SRC=%~dp0."
set "WORK=%TEMP%\dailyclient-publicar"

where git >nul 2>nul || (
  echo Falta Git. Instalalo desde https://git-scm.com/download/win y vuelve a ejecutar este archivo.
  start "" https://git-scm.com/download/win
  goto :fin
)
if not exist "%~dp0package.json" (
  echo Ejecuta este archivo desde la carpeta del proyecto ya descomprimida, no desde dentro del .zip.
  goto :fin
)
for /f "usebackq delims=" %%v in (`powershell -NoProfile -Command "(Get-Content -Raw -LiteralPath '%~dp0package.json' | ConvertFrom-Json).version"`) do set "VER=%%v"
if not defined VER (echo No se pudo leer la version de package.json & goto :fin)

echo Version a publicar: %VER%
echo.
if exist "%WORK%" rmdir /s /q "%WORK%"
echo [1/4] Descargando el repositorio...
git clone "%REPO%" "%WORK%" || goto :error

git -C "%WORK%" ls-remote --exit-code --tags origin "refs/tags/v%VER%" >nul 2>nul && (
  echo.
  echo La version %VER% ya esta publicada. Sube el numero en package.json antes de publicar de nuevo.
  goto :fin
)

echo [2/4] Copiando los archivos nuevos...
robocopy "%SRC%" "%WORK%" /E /XD .git node_modules out dist keys /XF *.pem *.zip /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 goto :error

cd /d "%WORK%" || goto :error
git config user.name >nul || git config user.name "Daily Studios"
git config user.email >nul || git config user.email "dailystudios@users.noreply.github.com"
git checkout -q -B main || goto :error

echo [3/4] Guardando los cambios...
git add -A || goto :error
git commit -q --allow-empty -m "DailyClient %VER%" || goto :error

echo [4/4] Subiendo a GitHub. Si se abre una ventana, inicia sesion con la cuenta del repositorio.
git push origin main || goto :error

echo.
echo LISTO. GitHub esta compilando la version %VER%; tarda unos minutos.
echo Cuando termine en verde, el cliente instalado avisara de la actualizacion.
start "" https://github.com/peeksupport/DailyClient/actions
goto :fin

:error
echo.
echo Algo fallo. Haz una captura de esta ventana para revisarlo.
:fin
echo.
pause
