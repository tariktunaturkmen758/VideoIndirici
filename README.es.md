<img src="eklenti/simge.png" width="72" alt="">

# Video İndirici – Descargador de vídeos

[Türkçe](README.md) · [English](README.en.md) · **Español**

Extensión para descargar vídeos en Brave, Chrome y Edge. Guarda vídeos **con su sonido** de YouTube, Instagram, X, TikTok y más de 1000 sitios compatibles con [yt-dlp](https://github.com/yt-dlp/yt-dlp). Sin anuncios, sin cuenta y sin rastreo; todo funciona en tu propio equipo.

<img src="docs/pencere-es.png" width="400" alt="Ventana de la extensión: descargar la página, elegir un fragmento, vídeos encontrados y cola de descargas">

<sub>Miniatura: Big Buck Bunny, © Blender Foundation, CC BY 3.0</sub>

## Qué hace

- **Descarga con un solo botón.** También encuentra los flujos HLS (m3u8), DASH (mpd) y mp4 de la página.
- **Es rápida.** Divide los vídeos de YouTube, HLS y DASH en partes y las descarga a la vez. Para acelerar también los mp4 normales, pon `aria2c.exe` en la carpeta `yardimci`.
- **Descarga solo el fragmento que quieras.** Por ejemplo, 50:03 – 50:23 o la última hora y media.
- **Corta vídeos ya descargados.** No recodifica, así que no pierde calidad.
- **Reanuda.** Si se corta la conexión, continúa donde se quedó.
- **Graba directos.** Detén la grabación cuando quieras y conserva lo grabado.
- **Pone las descargas en cola.** Puede apagar el equipo al terminar todo.
- **Envía al móvil.** Copia a un móvil Android por cable (requiere adb).
- **También guarda la descripción.** La opción «720p + descripción» guarda el texto de la descripción en un archivo aparte.
- **Habla tres idiomas.** Turco, inglés y español; se cambia en la parte inferior de la ventana.

## Instalación

Necesitas Windows 10/11 y [Python 3.10 o posterior](https://www.python.org/downloads/).

1. Descarga el [zip de la última versión](https://github.com/tariktunaturkmen758/VideoIndirici/releases/latest) y descomprímelo en una carpeta permanente.
2. Haz doble clic en `kur.bat` («instalar»). Instala todo lo necesario (yt-dlp, ffmpeg, deno) dentro de esa carpeta.
3. Abre la página de extensiones: `brave://extensions`, `chrome://extensions` o `edge://extensions`.
4. Activa el **Modo de desarrollador**, pulsa **Cargar descomprimida** y elige la carpeta `eklenti` («extensión»).

Los vídeos se guardan en `Descargas\Video`. Si mueves la carpeta, ejecuta `kur.bat` otra vez.

## Si algo falla

- **YouTube no descarga:** ejecuta `kur.bat` otra vez. Actualiza yt-dlp; YouTube cambia a menudo y esto suele bastar.
- **«El programa auxiliar no se inició»:** no se ejecutó `kur.bat` o se movió la carpeta.
- **El vídeo 2K/4K va a tirones:** elige la calidad «Mejor». En YouTube usa un formato de hasta 1080p que se reproduce con fluidez en cualquier equipo.

## Desinstalación

Ejecuta `kaldir.bat` («desinstalar»), quita la extensión del navegador y borra la carpeta.

## Privacidad y permisos

La extensión no envía tus datos a ningún sitio. La miniatura de la ventana se carga desde la dirección que da la página abierta (`i.ytimg.com` en YouTube). Observa las peticiones de red de tus pestañas para encontrar los vídeos. Para que también funcionen los vídeos que piden iniciar sesión, en todos los sitios excepto YouTube pasa las cookies de la página y de la dirección del vídeo solo a yt-dlp en tu propio equipo; el archivo temporal que usa para ello se borra al terminar la descarga.

## Responsabilidad

Descarga solo vídeos que tengas derecho a descargar. Respetar los derechos de autor y las condiciones de cada sitio es cosa tuya. No descarga emisiones protegidas con DRM (Netflix, etc.).

## Licencia

Publicada con licencia [MIT](LICENSE). Usa [yt-dlp](https://github.com/yt-dlp/yt-dlp), [FFmpeg](https://ffmpeg.org) y [Deno](https://deno.com), que se descargan durante la instalación con sus propias licencias.
