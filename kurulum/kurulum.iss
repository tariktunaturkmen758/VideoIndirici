; Tek dosyalık kurulum. Derlemek için: kurulum\derle.ps1
; Python'un taşınabilir sürümünü getirir; yt-dlp, ffmpeg ve deno kurulum sırasında PyPI'den iner. Yönetici izni istemez.
#define Surum "3.1"
#define Kimlik "com.video_indirici.yardimci"

[Setup]
AppId=VideoIndirici
AppName=Video İndirici
AppVersion={#Surum}
AppPublisherURL=https://github.com/tariktunaturkmen758/VideoIndirici
VersionInfoVersion={#Surum}
; Görünür bir klasör: kullanıcı "eklenti" klasörünü tarayıcıdan seçecek, AppData gizlidir.
DefaultDirName={%USERPROFILE}\VideoIndirici
DisableProgramGroupPage=yes
DefaultGroupName=Video İndirici
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
MinVersion=10.0
OutputDir=cikti
OutputBaseFilename=VideoIndirici-Kur
SetupIconFile=yapi\simge.ico
UninstallDisplayIcon={app}\simge.ico
WizardStyle=modern
ShowLanguageDialog=auto

[Languages]
Name: "tr"; MessagesFile: "compiler:Languages\Turkish.isl"
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[CustomMessages]
tr.Iniyor=yt-dlp, ffmpeg ve deno indiriliyor (birkaç dakika sürebilir)...
en.Iniyor=Downloading yt-dlp, ffmpeg and deno (this can take a few minutes)...
es.Iniyor=Descargando yt-dlp, ffmpeg y deno (puede tardar unos minutos)...
tr.Inmedi=Gerekli programlar indirilemedi. İnternet bağlantını denetle, sonra Başlat menüsünden "Video İndirici güncelle"yi çalıştır.
en.Inmedi=The required programs could not be downloaded. Check your connection, then run "Update Video İndirici" from the Start menu.
es.Inmedi=No se pudieron descargar los programas necesarios. Comprueba la conexión y ejecuta «Actualizar Video İndirici» desde el menú Inicio.
tr.Guncelle=Video İndirici güncelle
en.Guncelle=Update Video İndirici
es.Guncelle=Actualizar Video İndirici
tr.Adimlar=Tarayıcıya ekleme adımları
en.Adimlar=How to add it to the browser
es.Adimlar=Cómo añadirlo al navegador
tr.Goster=Son adımı göster: eklentiyi tarayıcıya ekle
en.Goster=Show the last step: add the extension to the browser
es.Goster=Mostrar el último paso: añadir la extensión al navegador

[InstallDelete]
; Eski sürümün dosyası kalmasın
Type: filesandordirs; Name: "{app}\eklenti"

[Files]
Source: "..\eklenti\*"; DestDir: "{app}\eklenti"; Flags: recursesubdirs ignoreversion
Source: "..\yardimci\host.py"; DestDir: "{app}\yardimci"; Flags: ignoreversion
Source: "..\yardimci\diller.py"; DestDir: "{app}\yardimci"; Flags: ignoreversion
Source: "..\yardimci\host.bat"; DestDir: "{app}\yardimci"; Flags: ignoreversion
Source: "..\yardimci\{#Kimlik}.json"; DestDir: "{app}\yardimci"; Flags: ignoreversion
Source: "yapi\ortam\*"; DestDir: "{app}\yardimci\ortam"; Flags: recursesubdirs ignoreversion
Source: "yapi\simge.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "guncelle.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "adimlar.html"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion

[Registry]
; Brave, Chrome anahtarını okur.
Root: HKCU; Subkey: "Software\Google\Chrome\NativeMessagingHosts\{#Kimlik}"; ValueType: string; ValueData: "{app}\yardimci\{#Kimlik}.json"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Microsoft\Edge\NativeMessagingHosts\{#Kimlik}"; ValueType: string; ValueData: "{app}\yardimci\{#Kimlik}.json"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Chromium\NativeMessagingHosts\{#Kimlik}"; ValueType: string; ValueData: "{app}\yardimci\{#Kimlik}.json"; Flags: uninsdeletekey

[Icons]
Name: "{group}\{cm:Adimlar}"; Filename: "{app}\adimlar.html"; IconFilename: "{app}\simge.ico"
Name: "{group}\{cm:Guncelle}"; Filename: "{app}\guncelle.bat"; IconFilename: "{app}\simge.ico"

[Run]
Filename: "{app}\adimlar.html"; Description: "{cm:Goster}"; Flags: postinstall shellexec skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{app}\yardimci\ortam"
Type: filesandordirs; Name: "{app}\yardimci\__pycache__"

[Code]
procedure CurStepChanged(Adim: TSetupStep);
var
  Kod: Integer;
begin
  if Adim <> ssPostInstall then Exit;
  WizardForm.StatusLabel.Caption := CustomMessage('Iniyor');
  WizardForm.FilenameLabel.Caption := '';
  WizardForm.ProgressGauge.Style := npbstMarquee;
  if not Exec(ExpandConstant('{app}\guncelle.bat'), '/sessiz', ExpandConstant('{app}'), SW_HIDE, ewWaitUntilTerminated, Kod) or (Kod <> 0) then
    SuppressibleMsgBox(CustomMessage('Inmedi'), mbError, MB_OK, IDOK);
  WizardForm.ProgressGauge.Style := npbstNormal;
end;
