@echo off
rem kur.bat sanal ortam (Scripts\) kurar, tek dosyalık kurulum taşınabilir Python koyar.
set "PY=%~dp0ortam\Scripts\python.exe"
if not exist "%PY%" set "PY=%~dp0ortam\python.exe"
"%PY%" -X utf8 "%~dp0host.py" %*
