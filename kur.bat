@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
echo Video İndirici kuruluyor... / Installing...
set "PY="
py -3 -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1 && set "PY=py -3"
if not defined PY python -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1 && set "PY=python"
if not defined PY (
  echo Python 3.10 ya da yenisi bulunamadı. https://www.python.org/downloads/ adresinden kurup yeniden dene.
  echo Python 3.10 or newer was not found. Install it from the address above and try again.
  if not "%~1"=="/sessiz" pause
  exit /b 1
)
if not exist "yardimci\ortam\Scripts\python.exe" %PY% -m venv "yardimci\ortam" || goto hata
"yardimci\ortam\Scripts\python.exe" -m pip install -q --disable-pip-version-check -U "yt-dlp[default,deno]" imageio-ffmpeg || goto hata
rem Brave, Chrome anahtarını okur.
for %%K in ("Google\Chrome" "Microsoft\Edge" "Chromium") do (
  reg add "HKCU\Software\%%~K\NativeMessagingHosts\com.video_indirici.yardimci" /ve /t REG_SZ /d "%~dp0yardimci\com.video_indirici.yardimci.json" /f >nul || goto hata
)
echo.
echo Tamam. Şimdi tarayıcıda uzantılar sayfasını aç, Geliştirici modu'nu aç,
echo "Paketlenmemiş öğe yükle" de ve aşağıdaki klasörü seç.
echo.
echo Done. Now open the extensions page of your browser, turn on Developer mode,
echo click "Load unpacked" and choose this folder:
echo.
echo   %~dp0eklenti
if not "%~1"=="/sessiz" pause
exit /b 0
:hata
echo Kurulum tamamlanamadı. Yukarıdaki hatayı oku, internet bağlantını denetleyip yeniden çalıştır.
echo Installation failed. Read the error above, check your connection and run this again.
if not "%~1"=="/sessiz" pause
exit /b 1
