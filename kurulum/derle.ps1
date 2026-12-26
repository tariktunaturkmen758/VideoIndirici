# kurulum\cikti\VideoIndirici-Kur.exe üretir. Inno Setup 6 gerekir: https://jrsoftware.org/isinfo.php
param([string]$Iscc = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe", [string]$Python = '3.13.14')
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$yapi = "$PSScriptRoot\yapi"
$ortam = "$yapi\ortam"
if (Test-Path $yapi) { Remove-Item $yapi -Recurse -Force }
New-Item -ItemType Directory $ortam | Out-Null

Invoke-WebRequest -UseBasicParsing "https://www.python.org/ftp/python/$Python/python-$Python-embed-amd64.zip" -OutFile "$yapi\python.zip"
Expand-Archive "$yapi\python.zip" $ortam
$imza = Get-AuthenticodeSignature "$ortam\python.exe"
if ($imza.Status -ne 'Valid' -or $imza.SignerCertificate.Subject -notmatch 'Python Software Foundation') { throw 'Python imzası geçersiz' }
# ._pth dışındaki yollar aranmaz: paket klasörü ve host.py'nin klasörü (..) eklenir.
$pth = Get-Item "$ortam\python*._pth"
Set-Content $pth.FullName -Encoding ascii -Value @("$($pth.BaseName).zip", '.', 'Lib\site-packages', '..', 'import site')

# pip'in kendisi; geri kalanı kurulum sırasında kullanıcıda iner.
$pip = (Invoke-RestMethod 'https://pypi.org/pypi/pip/json').urls | Where-Object packagetype -eq 'bdist_wheel'
Invoke-WebRequest -UseBasicParsing $pip.url -OutFile "$yapi\$($pip.filename)"
if ((Get-FileHash "$yapi\$($pip.filename)" -Algorithm SHA256).Hash -ne $pip.digests.sha256) { throw 'pip özeti tutmuyor' }
& "$ortam\python.exe" -c "import sys, runpy; sys.path.insert(0, sys.argv.pop(1)); sys.argv[0] = '-m pip'; runpy.run_module('pip', run_name='__main__')" "$yapi\$($pip.filename)" install -q --no-index --no-warn-script-location "$yapi\$($pip.filename)"
if ($LASTEXITCODE) { throw 'pip kurulamadı' }

# Simge: PNG'leri tek .ico içinde toplar (Vista'dan beri ico PNG taşıyabilir).
$png = 16, 32, 48, 128 | ForEach-Object { , [IO.File]::ReadAllBytes("$PSScriptRoot\..\eklenti\simge$(if ($_ -ne 128) { "-$_" }).png") }
$w = New-Object IO.BinaryWriter ([IO.File]::Create("$yapi\simge.ico"))
$w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]4)
$yer = 6 + 16 * 4
for ($i = 0; $i -lt 4; $i++) {
  $b = [byte](16, 32, 48, 128)[$i]
  $w.Write([byte[]]($b, $b, 0, 0)); $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$png[$i].Length); $w.Write([uint32]$yer)
  $yer += $png[$i].Length
}
$png | ForEach-Object { $w.Write([byte[]]$_) }
$w.Close()

& $Iscc /Q "$PSScriptRoot\kurulum.iss"
if ($LASTEXITCODE) { throw 'Derleme başarısız' }
Get-ChildItem "$PSScriptRoot\cikti\*.exe" | Select-Object Name, Length
