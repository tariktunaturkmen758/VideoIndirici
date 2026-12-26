<img src="eklenti/simge.png" width="72" alt="">

# Video İndirici – Video Downloader

[Türkçe](README.md) · **English** · [Español](README.es.md)

A video downloader extension for Brave, Chrome and Edge. It saves videos **with their sound** from YouTube, Instagram, X, TikTok and 1000+ other sites supported by [yt-dlp](https://github.com/yt-dlp/yt-dlp). No ads, no account, no tracking; everything runs on your own computer.

<img src="docs/pencere-en.png" width="400" alt="The extension window: download the page, choose a section, videos found and the download queue">

<sub>Thumbnail: Big Buck Bunny, © Blender Foundation, CC BY 3.0</sub>

## What it does

- **Downloads with one button.** It also finds HLS (m3u8), DASH (mpd) and mp4 streams on the page.
- **Fast.** It splits YouTube, HLS and DASH videos into pieces and downloads them at the same time. To speed up plain mp4 files too, put `aria2c.exe` in the `yardimci` folder.
- **Gets only the section you want.** For example 50:03 – 50:23, or the last 1.5 hours.
- **Cuts downloaded videos.** No re-encoding, so no quality loss.
- **Resumes.** If the connection drops, it continues where it stopped.
- **Records live streams.** Stop whenever you like and keep what was recorded.
- **Queues downloads.** It can shut the computer down when everything is done.
- **Sends to your phone.** Copies to an Android phone over a cable (needs adb).
- **Keeps the description too.** The “720p + description” option saves the video's description text next to it as a separate file.
- **Speaks three languages.** Turkish, English and Spanish; switch at the bottom of the window.

## Installation

You need Windows 10/11 (64-bit). You do not need to install Python, and it does not ask for administrator rights.

1. Download and run **[VideoIndirici-Kur.exe](https://github.com/tariktunaturkmen758/VideoIndirici/releases/latest/download/VideoIndirici-Kur.exe)**. It downloads yt-dlp, ffmpeg and deno during setup.
2. Follow the page that opens at the end to add the extension: on the extensions page turn on **Developer mode**, click **Load unpacked** and choose the folder shown.

The installer is not digitally signed, so Windows may show an “unknown publisher” warning. Download it only from here; its source is in the [`kurulum`](kurulum) folder. If you prefer, use the manual installation below.

Videos are saved to `Downloads\Video`.

<details>
<summary>Manual installation (needs Python 3.10 or newer)</summary>

1. Download the [zip of the latest release](https://github.com/tariktunaturkmen758/VideoIndirici/releases/latest) and extract it to a permanent folder.
2. Double-click `kur.bat` (“install”). It puts everything it needs inside that folder.
3. On the extensions page (`brave://extensions`, `chrome://extensions` or `edge://extensions`) turn on **Developer mode**, click **Load unpacked** and choose the `eklenti` (“extension”) folder.

If you move the folder, run `kur.bat` again.

</details>

## Troubleshooting

- **YouTube does not download:** run **Update Video İndirici** from the Start menu (or `kur.bat` if you installed manually). It updates yt-dlp; YouTube changes often and this usually fixes it.
- **“The helper program did not start”:** it is not installed, or the folder was moved. Install it again.
- **“This video is protected (DRM)”:** encrypted streams such as Netflix cannot be downloaded. Use the download feature in the platform's own app.
- **2K/4K video stutters:** set the quality to “Best”. On YouTube it picks a format up to 1080p that plays smoothly on any computer.

## Uninstalling

Remove Video İndirici in Windows under **Settings › Apps**, then remove the extension from the browser. If you installed manually, run `kaldir.bat` (“uninstall”) and delete the folder. Your videos are not touched.

## Privacy and permissions

The extension does not send your data anywhere. The thumbnail in the window is loaded from the address given by the open page (`i.ytimg.com` on YouTube). It looks at network requests in your tabs to find video streams. So that videos behind a login also work, on every site except YouTube it passes the cookies of the page and the video address only to yt-dlp on your own computer; the temporary file used for this is deleted when the download ends.

## Responsibility

Only download videos you have the right to download. Respecting copyright and each site's terms is up to you. It does not download DRM-protected streams (Netflix etc.).

## License

Released under the [MIT](LICENSE) license. It uses [yt-dlp](https://github.com/yt-dlp/yt-dlp), [FFmpeg](https://ffmpeg.org) and [Deno](https://deno.com), which are downloaded during installation under their own licenses. The installer includes the embeddable version of [Python](https://www.python.org) (PSF license). Code comments are in Turkish.
