@echo off
chcp 65001 >nul
echo Video İndirici güncelleniyor... / Updating... / Actualizando...
"%~dp0yardimci\ortam\python.exe" -X utf8 -m pip install -q --disable-pip-version-check --no-warn-script-location -U "yt-dlp[default,deno]" imageio-ffmpeg
if errorlevel 1 goto hata
echo Tamam. / Done. / Listo.
if not "%~1"=="/sessiz" pause
exit /b 0
:hata
echo Olmadı. İnternet bağlantını denetleyip yeniden dene. / Failed. Check your connection and try again. / Error. Comprueba la conexión e inténtalo de nuevo.
if not "%~1"=="/sessiz" pause
exit /b 1
