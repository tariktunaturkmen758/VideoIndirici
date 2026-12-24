@echo off
chcp 65001 >nul
for %%K in ("Google\Chrome" "Microsoft\Edge" "Chromium") do (
  reg delete "HKCU\Software\%%~K\NativeMessagingHosts\com.video_indirici.yardimci" /f >nul 2>&1
)
echo Kayıtlar silindi. Eklentiyi tarayıcıdan kaldırıp bu klasörü silebilirsin. İndirdiğin videolara dokunulmadı.
echo Registry entries removed. Remove the extension from the browser, then you can delete this folder. Your videos were not touched.
if not "%~1"=="/sessiz" pause
