<img src="eklenti/simge.png" width="72" alt="">

# Video İndirici

**Türkçe** · [English](README.en.md) · [Español](README.es.md)

Brave, Chrome ve Edge için video indirme eklentisi. YouTube, Instagram, X, TikTok ve [yt-dlp](https://github.com/yt-dlp/yt-dlp)'nin tanıdığı 1000'den çok siteden videoyu **sesiyle birlikte** indirir. Reklam, hesap ve izleme yok; her şey kendi bilgisayarında çalışır.

<img src="docs/pencere-tr.png" width="400" alt="Eklenti penceresi: sayfayı indir, bölüm seç, bulunan videolar ve indirme sırası">

<sub>Kapak: Big Buck Bunny, © Blender Foundation, CC BY 3.0</sub>

## Neler yapar

- **Tek düğmeyle indirir.** Sayfadaki HLS (m3u8), DASH (mpd) ve mp4 akışlarını da kendisi bulur.
- **Hızlıdır.** YouTube, HLS ve DASH videolarını parçalara bölüp aynı anda indirir. Düz mp4'ler de hızlansın istersen `aria2c.exe`'yi `yardimci` klasörüne koy.
- **Yalnız istediğin bölümü alır.** Örneğin 50:03 – 50:23 arası ya da son 1,5 saat.
- **İnmiş videoyu keser.** Yeniden kodlamaz, kalite düşmez.
- **Yarıda kalanı sürdürür.** Bağlantı koparsa kaldığı yerden devam eder.
- **Canlı yayını kaydeder.** İstediğin anda durdurursun, o ana kadarki kısım kalır.
- **Sıraya alır.** Hepsi bitince bilgisayarı kapatabilir.
- **Telefona gönderir.** Android telefona kabloyla aktarır (adb gerekir).
- **Açıklamayı da saklar.** “720p + açıklama” seçeneği, videonun açıklama metnini yanına ayrı bir dosya olarak kaydeder.
- **Üç dil konuşur.** Türkçe, İngilizce ve İspanyolca; pencerenin altından değişir.

## Kurulum

Windows 10/11 (64 bit) gerekir. Python kurman gerekmez, yönetici izni istemez.

1. **[VideoIndirici-Kur.exe](https://github.com/tariktunaturkmen758/VideoIndirici/releases/latest/download/VideoIndirici-Kur.exe)** dosyasını indir ve çalıştır. yt-dlp, ffmpeg ve deno kurulum sırasında iner.
2. Sonunda açılan sayfadaki adımlarla eklentiyi tarayıcıya ekle: uzantılar sayfasında **Geliştirici modu**'nu aç, **Paketlenmemiş öğe yükle**'ye bas ve gösterilen klasörü seç.

Kurulum dosyası dijital imzalı olmadığı için Windows “bilinmeyen yayımcı” uyarısı gösterebilir. Dosyayı yalnız buradan indir; kaynağı [`kurulum`](kurulum) klasöründedir. Güvenmezsen aşağıdaki elle kurulumu kullan.

Videolar `İndirilenler\Video` klasörüne iner.

<details>
<summary>Elle kurulum (Python 3.10 ya da yenisi gerekir)</summary>

1. [Son sürümün zip dosyasını](https://github.com/tariktunaturkmen758/VideoIndirici/releases/latest) indir ve kalıcı bir klasöre çıkar.
2. `kur.bat` dosyasına çift tıkla. Gerekli her şeyi bu klasörün içine kurar.
3. Uzantılar sayfasında (`brave://extensions`, `chrome://extensions` ya da `edge://extensions`) **Geliştirici modu**'nu aç, **Paketlenmemiş öğe yükle**'ye bas ve `eklenti` klasörünü seç.

Klasörü taşırsan `kur.bat`'ı yeniden çalıştır.

</details>

## Sorun olursa

- **YouTube indirmiyor:** Başlat menüsünden **Video İndirici güncelle**'yi (elle kurduysan `kur.bat`'ı) çalıştır. yt-dlp'yi günceller; YouTube sık değiştiği için çoğu zaman bu yeter.
- **“Yardımcı program çalışmadı” yazıyor:** Kurulum yapılmamış ya da klasör taşınmış. Yeniden kur.
- **“Bu yayın korumalı (DRM)” yazıyor:** Netflix gibi şifreli yayınlar indirilemez. Platformun kendi uygulamasındaki indirme özelliğini kullan.
- **2K/4K video takılıyor:** Kaliteyi “En iyi” yap. YouTube'da 1080p'ye kadar, her bilgisayarda akıcı oynayan biçimi seçer.

## Kaldırma

Windows'ta **Ayarlar › Uygulamalar**'dan Video İndirici'yi kaldır, sonra eklentiyi tarayıcıdan sil. Elle kurduysan `kaldir.bat`'ı çalıştırıp klasörü sil. İndirdiğin videolara dokunulmaz.

## Gizlilik ve izinler

Eklenti hiçbir yere veri göndermez. Penceredeki kapak resmi, açık sayfanın verdiği adresten (YouTube'da `i.ytimg.com`) yüklenir. Akışları bulmak için sekmelerdeki ağ isteklerine bakar. Giriş isteyen videolar da insin diye, YouTube dışındaki sitelerde sayfanın ve video adresinin çerezlerini yalnız kendi bilgisayarındaki yt-dlp'ye verir; bunun için yazılan geçici dosya indirme bitince silinir.

## Sorumluluk

Yalnız indirme hakkın olan videoları indir. Telif hakkına ve sitelerin kullanım koşullarına uymak sana aittir. DRM korumalı yayınları (Netflix vb.) indirmez.

## Lisans

[MIT](LICENSE) lisanslıdır. [yt-dlp](https://github.com/yt-dlp/yt-dlp), [FFmpeg](https://ffmpeg.org) ve [Deno](https://deno.com) kullanır; bunlar kurulumda kendi lisanslarıyla indirilir. Kurulum dosyası [Python](https://www.python.org)'un taşınabilir sürümünü içerir (PSF lisansı).
