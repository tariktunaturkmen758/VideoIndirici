"""Brave eklentisinden gelen videoyu yt-dlp ile İndirilenler\\Video klasörüne indirir.

Native messaging: her mesaj 4 baytlık uzunluk (little-endian) + UTF-8 JSON. stdout yalnız bu mesajlar içindir.
Gelen:  {"url", "baslik", "dogrudan": bool, "kalite": "en_iyi|en_yuksek|1080|720|ses", "basliklar": {ad: değer},
         "aralik": {"bas", "son"} (isteğe bağlı, ör. "-1:30:00"), "cerezler": [chrome.cookies nesneleri]}
         "kimlik": eklentinin indirme kimliği (yarım dosyalar .yarim\\<kimlik>'te durur, "Devam et" oradan sürer),
         "sayfa": videonun sayfası, "ad": önceki denemenin dosya adı (devam ederken ad değişmesin),
         "drm": true (isteğe bağlı: sayfa korumalı oynatıcı kullanıyor; indirme olmazsa nedeni budur),
         "aciklama": true (isteğe bağlı: açıklama metni de .description dosyası olarak kaydedilir)}
        ya da   {"ac": "<indirilen dosya>"} (Gezgin'de göster), {"sil": kimlik} (yarım dosyaları sil),
                {"kes": {"dosya", "bas", "son", "sil": bool}} (inmiş dosyadan bir bölümü kalite kaybı olmadan ayır),
                {"kapat": true} (2 dk sonra bilgisayarı kapat), {"kapatma_iptal": true},
                {"telefon": "<indirilen dosya>"} (kabloyla bağlı Android telefona adb ile gönder, ilerlemeli)
        İndirme sürerken: {"bitir": true} canlı yayın kaydını bitirir (o ana kadarki kısım kaydedilir).
Giden:  {"tur": "ilerleme", "yuzde", "hiz"}, {"tur": "ad", "ad"} ... sonra {"tur": "bitti", "dosya"} ya da {"tur": "hata", "mesaj"}
        {"tur": "yenile"}: bağlantının imzası doldu (403); eklenti sayfayı açıp yeni bağlantıyı {"url", "basliklar"}
        ya da {"hata"} olarak gönderir. {"tur": "canli"}: bu bir canlı yayın, bitene (ya da "bitir"e) kadar kaydedilir.

Hız: HLS/DASH parçaları 16'şar paralel iner (-N 16). Tek parça dosyalar (mp4) aria2c varsa
16 bağlantıyla iner; yoksa tek bağlantı (yt-dlp'nin kendi indiricisi). YouTube'da aria2c kullanılmaz (403 alabiliyor):
yt-dlp dosyayı 8 paralel parçayla kendisi indirir. YouTube için yt-dlp-ejs paketi de kurulu olmalı (kur.bat kurar);
yoksa YouTube bağlantıları 403 verebilir.
"""
import http.cookiejar, json, os, pathlib, queue, re, shutil, struct, subprocess, sys, tempfile, threading, time
import urllib.error, urllib.parse, urllib.request
from urllib.parse import urljoin
from collections import deque

import diller
from diller import c

KLASOR = os.path.join(os.path.expanduser("~"), "Downloads", "Video")
ESKI_KLASOR = os.path.join(os.path.expanduser("~"), "Videos", "Claude")  # 2.x'in ikinci klasörü; listede duran dosyalar açılabilsin
YARIM = os.path.join(KLASOR, ".yarim")  # indirme kimliği başına yarım dosyalar
BURASI = os.path.dirname(os.path.abspath(__file__))
BICIM = {
    "en_iyi": "bv*+ba/b",
    "en_yuksek": "bv*+ba/b",
    "1080": "bv*[height<=1080]+ba/b[height<=1080]/b",
    "720": "bv*[height<=720]+ba/b[height<=720]/b",
    "ses": "ba/b",
}
# YouTube 1080p üstünü yalnız VP9/AV1 verir; bunlar zayıf ya da meşgul bilgisayarda takılıp sesin gerisinde kalabilir.
# Bu yüzden "en iyi" orada H.264 + AAC'dir (1080p'ye kadar); 2K/4K isteyen "en_yuksek" seçer.
# formats=dashy verilince yt-dlp HLS (m3u8) akışlarını öne alıyor: ~%25 daha büyük, sesi ayrı türden. Önce HLS olmayanlar;
# canlı yayında yalnız HLS olabildiği için sonda BICIM durur.
YT_DUZ = "[protocol!*=m3u8]"
YOUTUBE_BICIM = {
    "en_iyi": f"bv*[vcodec^=avc1]{YT_DUZ}+ba[ext=m4a]{YT_DUZ}/bv*{YT_DUZ}+ba{YT_DUZ}/" + BICIM["en_iyi"],
    "en_yuksek": f"bv*{YT_DUZ}+ba{YT_DUZ}/" + BICIM["en_yuksek"],
    "1080": f"bv*[height<=1080]{YT_DUZ}+ba{YT_DUZ}/" + BICIM["1080"],
    "720": f"bv*[height<=720]{YT_DUZ}+ba{YT_DUZ}/" + BICIM["720"],
    "ses": f"ba{YT_DUZ}/" + BICIM["ses"],
}
YOUTUBE = re.compile(r"https?://([\w-]+\.)*(youtube\.com|youtu\.be|youtube-nocookie\.com)/", re.I)


def indirilen_mi(yol):
    """Yalnız indirme klasörlerindeki dosyalara dokunulur."""
    return os.path.dirname(yol) in (KLASOR, ESKI_KLASOR) and os.path.isfile(yol)


GIRIS = [sys.stdin.buffer]  # eklentiden gelen mesajlar


def girisi_ayir():
    """Mesaj borusunu yalnız bu sürece ayırır; alt süreçler (yt-dlp, ffmpeg) boş giriş devralır. Yoksa dinle() boruyu
    okurken aynı boruyu devralan alt süreç Windows'ta açılışta sonsuza dek takılıyor, sıra da ilerlemiyordu."""
    GIRIS[0] = os.fdopen(os.dup(0), "rb")
    bos = os.open(os.devnull, os.O_RDONLY)
    os.dup2(bos, 0)
    os.close(bos)


def oku():
    boy = GIRIS[0].read(4)
    if len(boy) < 4:
        sys.exit(0)
    return json.loads(GIRIS[0].read(struct.unpack("<I", boy)[0]).decode("utf-8"))


YAZ_KILIDI = threading.Lock()  # canlı kayıt ve telefon ilerlemesi ayrı iş parçacığından yazar


def yaz(mesaj):
    veri = json.dumps(mesaj, ensure_ascii=False).encode("utf-8")
    with YAZ_KILIDI:
        sys.stdout.buffer.write(struct.pack("<I", len(veri)) + veri)
        sys.stdout.buffer.flush()


# İndirme sürerken eklentiden gelenleri ayrı iş parçacığı okur: "bitir" ve İptal (bağlantı kapanınca EOF) hemen
# fark edilir, çalışan yt-dlp durdurulur. Diğer mesajlar (yenile cevabı) GELEN kuyruğuna düşer.
GELEN = queue.Queue()
BITIR, IPTAL = threading.Event(), threading.Event()
SUREC = [None]  # çalışan yt-dlp


def durdur():
    p = SUREC[0]
    if p and p.poll() is None:
        subprocess.run(["taskkill", "/T", "/F", "/PID", str(p.pid)], capture_output=True,
                       creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))


def dinle():
    while True:
        boy = GIRIS[0].read(4)
        if len(boy) < 4:
            IPTAL.set()
            durdur()
            GELEN.put({"hata": "iptal"})
            return
        m = json.loads(GIRIS[0].read(struct.unpack("<I", boy)[0]).decode("utf-8"))
        if m.get("bitir"):
            BITIR.set()
            durdur()
        else:
            GELEN.put(m)


def ffmpeg_bul():
    yol = shutil.which("ffmpeg")
    if yol:
        return yol
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def aria2c_bul():
    yerel = os.path.join(BURASI, "aria2c.exe")
    return yerel if os.path.isfile(yerel) else shutil.which("aria2c")


def cerez_dosyasi(cerezler):
    """chrome.cookies nesnelerini yt-dlp'nin okuduğu Netscape biçiminde geçici dosyaya yazar."""
    f = tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8")
    f.write("# Netscape HTTP Cookie File\n")
    for z in cerezler:
        alt = "TRUE" if z["domain"].startswith(".") else "FALSE"  # biçim: alt alan TRUE ⇔ nokta ile başlar
        f.write("\t".join([z["domain"], alt, z["path"], "TRUE" if z["secure"] else "FALSE",
                           str(int(z.get("expirationDate", 0))), z["name"], z["value"]]) + "\n")
    f.close()
    return f.name


def dosya_adi(baslik):
    """Başlığı Windows'ta geçerli bir dosya adına çevirir (yt-dlp şablonunda kullanılacaksa % ayrıca kaçırılmalı)."""
    ad = re.sub(r'[<>:"/\\|?*\x00-\x1f]', " ", baslik or "")
    return re.sub(r"\s+", " ", ad).strip(" .")[:100] or "video"


def sure_coz(metin):
    """'1:30:00', '90:00', '45', '-1:30:00' → saniye (eksi: sondan). Boş → None."""
    metin = (metin or "").strip()
    if not metin:
        return None
    eksi = metin.startswith("-")
    sn = 0.0
    for parca in metin.lstrip("-").split(":"):
        sn = sn * 60 + float(parca)
    return -sn if eksi else sn


def aralik_adi(aralik):
    """Dosya adına eklenecek kısım, ör. '(-1.30.00 - son)'. Aynı videonun farklı aralıkları çakışmasın."""
    bas = (aralik.get("bas") or c("baş")).replace(":", ".")
    son = (aralik.get("son") or c("son")).replace(":", ".")
    return f"({bas} - {son})"


def yt_dlp_ortak(istek, kalite):
    """Hem bilgi alma (-J) hem indirme komutunda aynı olan seçenekler."""
    bicim = (YOUTUBE_BICIM if YOUTUBE.match(istek["url"]) else BICIM)[kalite]
    k = [sys.executable, "-X", "utf8", "-m", "yt_dlp", "--no-playlist", "-f", bicim]
    if kalite != "ses":  # aynı çözünürlükte her oynatıcının açtığı h264/aac'i seç; 4K gibi yalnız VP9/AV1 olanlarda onlar iner
        k += ["-S", "res,fps,+codec:avc:m4a"]
    if shutil.which("node"):
        k += ["--js-runtimes", "node"]
    for ad, deger in (istek.get("basliklar") or {}).items():
        if ad.lower() in ("referer", "origin", "user-agent") and deger:
            k += ["--add-headers", f"{ad}:{deger}"]
    return k


ILERLEME = ["--newline", "--progress", "--progress-delta", "1",
            "--progress-template", "download:YUZDE %(progress._percent_str)s|%(progress._speed_str)s",
            "--print", "after_move:DOSYA %(filepath)s"]
# Bulunamayan parçayı atlayıp boşluklu dosya üretme: hata ver, yeniden denensin (imza dolmuşsa yenilensin).
PARCA_AYARI = ["--abort-on-unavailable-fragments", "--fragment-retries", "3", "--retry-sleep", "fragment:exp=1:4"]
deneme = {"yasak": False, "ilerledi": False}  # son denemede 401/403/410 alındı mı, bir şey indi mi
# Canlı yayında ffmpeg tek parça kaydeder, yüzde yoktur: süre ve boyut yarım dosyadan okunur.
CANLI = ["--print", "before_dl:CANLI %(is_live)s"]


def yarim_klasoru(istek):
    return os.path.join(YARIM, istek["kimlik"])


def ad_sablonu(ad):
    return ad.replace("%", "%%") + ".%(ext)s"


def komut_kur(istek, kalite, aria2c, ek_ad=""):
    sablon = ad_sablonu(istek["ad"]) if istek.get("ad") else (
        (dosya_adi(istek.get("baslik")).replace("%", "%%") + " [%(id)s]" if istek.get("dogrudan")
         else "%(title).120B [%(id)s]") + (" " + ek_ad if ek_ad else "") + ".%(ext)s")
    k = yt_dlp_ortak(istek, kalite) + ["--no-mtime", "--ffmpeg-location", ffmpeg_bul(),
                                        "-P", KLASOR, "-P", "temp:" + yarim_klasoru(istek), "-o", sablon,
                                        "--concurrent-fragments", "16"] + ILERLEME + PARCA_AYARI
    k += ["--print", "before_dl:AD %(filename)s"] + CANLI  # ilk denemenin adı; devam ederken aynı ad kullanılır
    k += ["-x", "--audio-format", "mp3"] if kalite == "ses" else ["--merge-output-format", "mp4"]
    if istek.get("aciklama"):
        k += ["--write-description"]
    if aria2c:
        k += ["--downloader", f"http:{aria2c}",
              "--downloader-args", "aria2c:-x16 -s16 -j16 -k1M --file-allocation=none --console-log-level=warn"]
    return k


# ör. "[#b9adfd 8.0MiB/30MiB(26%) CN:16 DL:5.1MiB ETA:4s]"
ARIA2_ILERLEME = re.compile(r"^\[#\w+ \S+\((\d+)%\).*?DL:([\d.]+\w+)")
# Korumalı (DRM) yayınlar indirilmez; amaç anlaşılmaz hata yerine nedenini söylemek.
DRM_HATASI = re.compile(r"DRM[ -]protect|use DRM protection|\[DRM\]", re.I)
DRM_LISTE = re.compile(r'^#EXT-X-(?:SESSION-)?KEY:[^\n]*KEYFORMAT="(?!identity)', re.M)  # Widevine, PlayReady, FairPlay
DRM_SITE = re.compile(r"https?://([\w-]+\.)*(netflix|primevideo|disneyplus|hbomax|hulu)\.com/", re.I)
YASAK = re.compile(r"HTTP(?: Error| error|/\d(?:\.\d)?)?[: ]+(401|403|410)\b", re.I)


def ad_bildir(ad):
    if ad and not ISTEK.get("ad"):
        ISTEK["ad"] = ad
        yaz({"tur": "ad", "ad": ad})


def yarim_parcalar():
    """Canlı kaydın yarım dosyaları (ffmpeg'in yazdığı .part; video ve ses ayrıysa iki tane)."""
    yol = yarim_klasoru(ISTEK)
    if not os.path.isdir(yol):
        return []
    return [os.path.join(yol, a) for a in os.listdir(yol) if a.endswith(".part") and "-Frag" not in a]


def kayit_izle():
    """Canlı kayıt sürerken her 3 sn'de geçen süreyi ve boyutu bildirir."""
    bas = time.time()
    try:
        while SUREC[0] and SUREC[0].poll() is None and not BITIR.is_set():
            mb = sum(os.path.getsize(p) for p in yarim_parcalar()) / 1048576
            sn = int(time.time() - bas)
            boyut = f"{mb / 1024:.2f} GB" if mb >= 1024 else f"{mb:.0f} MB"
            yaz({"tur": "ilerleme", "yuzde": "",
                 "hiz": f"{c('kaydediliyor')} · {sn // 3600}:{sn % 3600 // 60:02d}:{sn % 60:02d} · {boyut}"})
            time.sleep(3)
    except OSError:
        pass  # eklenti kapandı; dinle() zaten durdurur


def kaydi_kurtar():
    """Durdurulan (ya da kopan) canlı kaydın yarım dosyasını oynatılabilir mp4'e çevirir."""
    parcalar = [p for p in yarim_parcalar() if os.path.getsize(p) > 0]
    if not parcalar:
        return {"tur": "hata", "mesaj": c("Kayıttan hiçbir şey inmedi.")}
    yaz({"tur": "ilerleme", "yuzde": "", "hiz": c("kayıt kaydediliyor…")})
    ad = ISTEK.get("ad") or "canli kayit"
    hedef = os.path.join(KLASOR, ad + ".mp4")
    n = 2
    while os.path.exists(hedef):
        hedef, n = os.path.join(KLASOR, f"{ad} ({n}).mp4"), n + 1
    k = [ffmpeg_bul(), "-y", "-hide_banner", "-loglevel", "error"]
    for p in parcalar:
        k += ["-i", p]
    for i in range(len(parcalar)):
        k += ["-map", str(i)]
    r = subprocess.run(k + ["-c", "copy", "-movflags", "+faststart", hedef], capture_output=True, text=True,
                       encoding="utf-8", errors="replace", creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if r.returncode != 0 or not os.path.isfile(hedef):
        return {"tur": "hata", "mesaj": c("Kayıt kaydedilemedi: ") + r.stderr[-600:]}
    shutil.rmtree(yarim_klasoru(ISTEK), ignore_errors=True)
    return {"tur": "bitti", "dosya": hedef}


def calistir(komut, ilerleme=lambda yuzde, hiz: None):
    """yt-dlp'yi çalıştırır; (çıkış kodu, indirilen dosya, son satırlar) döndürür."""
    son = deque(maxlen=6)  # hata olursa kullanıcıya gösterilecek son satırlar
    dosya = None
    if IPTAL.is_set() or BITIR.is_set():
        return 1, None, son
    p = SUREC[0] = subprocess.Popen(komut, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                    text=True, encoding="utf-8", errors="replace",
                                    creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    try:
        for satir in p.stdout:
            satir = satir.strip()
            if satir.startswith("YUZDE "):
                yuzde, _, hiz = satir[6:].partition("|")
                deneme["ilerledi"] = True
                ilerleme(yuzde.strip(), hiz.strip())
            elif aria := ARIA2_ILERLEME.search(satir):  # aria2c varken yt-dlp yüzde yazmaz; aria2c kendi satırını yazar
                deneme["ilerledi"] = True
                ilerleme(aria.group(1) + "%", aria.group(2) + "/s")
            elif satir.startswith("DOSYA "):
                dosya = satir[6:]
            elif satir.startswith("AD "):
                ad_bildir(os.path.splitext(os.path.basename(satir[3:]))[0])
            elif satir == "CANLI True" and not ISTEK.get("canli"):
                ISTEK["canli"] = True
                yaz({"tur": "canli"})
                threading.Thread(target=kayit_izle, daemon=True).start()
            elif satir:
                if YASAK.search(satir):
                    deneme["yasak"] = True
                son.append(satir)
    except OSError:  # Brave bağlantıyı kapattı (İptal): aria2c/ffmpeg alt süreçleriyle birlikte durdur
        subprocess.run(["taskkill", "/T", "/F", "/PID", str(p.pid)], capture_output=True,
                       creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        raise
    finally:
        p.wait()
    return p.returncode, dosya, son


# ---- Zaman aralığı: HLS'de yalnız o aralığın parçaları, yine 16 paralel bağlantıyla ----
# yt-dlp'nin kendi --download-sections'ı ffmpeg ile tek bağlantıdan iner (ölçüldü: ~3 kat yavaş, ilerleme yok).
# Bunun yerine çalma listesi kırpılıp yerel bir .m3u8 yazılır, yt-dlp onu -N 16 ile indirir.

PAY = 10  # sn; bölüm bu kadar erken indirilir, sonra basi_duzelt() ana kareden temiz keser


def temiz_kes(yol, bas, sure, hedef):
    """[bas, bas+sure) bölümünü yeniden kodlamadan ayırır; başlangıç bas'tan önceki en yakın ana kareye çekilir.
    Ana kare dışında kesilirse ffmpeg öndeki kareleri mp4 düzenleme listesiyle gizler; Windows'un oynatıcısı bu listeyi
    yok sayıyor (ölçüldü) ve ses o kadar (saniyelerce olabilir) kayıyor."""
    gizli = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    k = [ffmpeg_bul(), "-hide_banner", "-loglevel", "error"]
    if bas > 0:
        r = subprocess.run(k + ["-copyts", "-ss", f"{bas:.3f}", "-i", yol, "-map", "0:v:0", "-c", "copy", "-frames:v", "1",
                                "-f", "framecrc", "-"], capture_output=True, text=True, creationflags=gizli)
        tb = re.search(r"#tb 0: (\d+)/(\d+)", r.stdout)
        kare = re.search(r"^0,\s*-?\d+,\s*(-?\d+),", r.stdout, re.M)
        if tb and kare:  # ses dosyasında görüntü yoktur: istenen yerden kesilir
            ana = max(int(kare[1]) * int(tb[1]) / int(tb[2]), 0)
            bas, sure = ana, sure + bas - ana
    # 10 ms öncesinden başla, öncekileri at (-copypriorss 0): ilk yazılan kare tam o ana kare olur, gizli kare kalmaz.
    k += ["-y", "-ss", f"{max(bas - 0.01, 0):.3f}", "-i", yol]
    k += (["-t", f"{sure:.3f}"] if sure != float("inf") else []) + ["-map", "0", "-c", "copy", "-copypriorss", "0"]
    if hedef.lower().endswith(".mp4"):
        k += ["-movflags", "+faststart"]
    return subprocess.run(k + [hedef], capture_output=True, text=True, encoding="utf-8", errors="replace", creationflags=gizli)


def basi_duzelt(dosya, bas, sure, gecici):
    """Payla indirilmiş bölümün başındaki fazlalığı ana kareden keser; olmazsa dosya olduğu gibi kalır."""
    os.makedirs(gecici, exist_ok=True)
    yeni = os.path.join(gecici, "bolum" + os.path.splitext(dosya)[1])
    r = temiz_kes(dosya, bas, sure, yeni)
    if r.returncode == 0 and os.path.isfile(yeni) and os.path.getsize(yeni):
        os.replace(yeni, dosya)


def kirp(metin, taban, bas, son, pay=0):
    """Medya çalma listesini [bas, son) saniye aralığına düşen parçalara indirir.
    (yeni liste, ilk parçanın saniyesi, istenen başlangıç, istenen bitiş) döndürür; uygun değilse None."""
    if "#EXT-X-STREAM-INF" in metin or "#EXTINF" not in metin:
        return None  # ana liste ya da tanımadığımız bir şey
    mutlak = lambda s: re.sub(r'URI="([^"]+)"', lambda m: f'URI="{urljoin(taban, m.group(1))}"', s)
    ust, parcalar, bekleyen = [], [], []
    sira, t, sure, anahtar, harita = 0, 0.0, None, None, None
    for s in metin.splitlines():
        s = s.strip()
        if not s or s in ("#EXTM3U", "#EXT-X-ENDLIST"):
            continue
        if s.startswith("#EXT-X-MEDIA-SEQUENCE:"):
            sira = int(s.split(":")[1])
        elif s.startswith("#EXTINF:"):
            sure = float(s[8:].split(",")[0])
            bekleyen.append(s)
        elif s.startswith("#EXT-X-KEY"):
            anahtar = mutlak(s)
            bekleyen.append(anahtar)
        elif s.startswith("#EXT-X-MAP"):
            harita = mutlak(s)
            bekleyen.append(harita)
        elif s.startswith("#"):
            (bekleyen if parcalar or sure is not None else ust).append(s)
        else:
            parcalar.append({"bas": t, "sure": sure or 0, "sira": sira, "etiket": bekleyen,
                             "uri": urljoin(taban, s), "anahtar": anahtar, "harita": harita})
            t += sure or 0
            sira += 1
            bekleyen, sure = [], None
    toplam = t
    if bas is not None and bas < 0:
        bas += toplam
    if son is not None and son < 0:
        son += toplam
    bas, son = max(bas or 0, 0), (son if son is not None else toplam)
    secilen = [p for p in parcalar if p["bas"] + p["sure"] > bas - pay and p["bas"] < son]
    if not secilen:
        return None
    ilk = secilen[0]
    cikti = ["#EXTM3U"] + ust + [f"#EXT-X-MEDIA-SEQUENCE:{ilk['sira']}"]  # anahtarda IV yoksa IV = sıra no
    for ek in (ilk["anahtar"], ilk["harita"]):  # ilk parçadan önce tanımlanmışsa yeniden yaz
        if ek and ek not in ilk["etiket"]:
            cikti.append(ek)
    for p in secilen:
        cikti += p["etiket"] + [p["uri"]]
    return "\n".join(cikti + ["#EXT-X-ENDLIST", ""]), ilk["bas"], bas, son


def getir(url, basliklar, cerez):
    jar = http.cookiejar.MozillaCookieJar()
    if cerez:
        jar.load(cerez, ignore_discard=True, ignore_expires=True)
    acici = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    with acici.open(urllib.request.Request(url, headers=basliklar or {}), timeout=30) as y:
        return y.read().decode("utf-8", "replace"), y.geturl()


def drm_hatasi():
    return {"tur": "hata", "mesaj": c("Bu yayın korumalı (DRM), indirilemez. Çevrimdışı izlemek için platformun kendi uygulamasındaki "
                                      "indirme özelliğini kullan.")}


def korumali_hls(istek, cerez):
    """m3u8 bağlantısı DRM'li mi? yt-dlp bazılarını fark etmeyip açılmayan bir dosya indiriyor (ölçüldü)."""
    if not urllib.parse.urlparse(istek["url"]).path.lower().endswith(".m3u8"):
        return False
    try:
        metin, taban = getir(istek["url"], istek.get("basliklar"), cerez)
        alt = re.search(r"^#EXT-X-STREAM-INF[^\n]*\n\s*([^#\s]\S*)", metin, re.M)
        if alt and not DRM_LISTE.search(metin):  # ana liste: anahtar satırı kalite listelerinin içindedir
            metin, _ = getir(urljoin(taban, alt[1]), istek.get("basliklar"), cerez)
        return bool(DRM_LISTE.search(metin))
    except (OSError, ValueError):
        return False  # bağlantı sorunu: asıl indirme kendi hatasını verir


def hls_aralik(istek, kalite, bilgi, cerez):
    """HLS biçimlerini kırpıp paralel indirir, ffmpeg ile birleştirir. HLS değilse None döndürür."""
    bicimler = bilgi.get("requested_formats") or [bilgi]
    if not all(b.get("protocol") in ("m3u8_native", "m3u8") for b in bicimler):
        return None
    bas, son = sure_coz(istek["aralik"].get("bas")), sure_coz(istek["aralik"].get("son"))
    gecici = yarim_klasoru(istek)  # yarıda kalırsa parçalar burada kalır, sonraki deneme kaldığı yerden sürer
    os.makedirs(gecici, exist_ok=True)
    ad = istek.get("ad") or "{} [{}] {}".format(
        dosya_adi(istek.get("baslik")) if istek.get("dogrudan") else dosya_adi(bilgi.get("title")),
        dosya_adi(bilgi.get("id")), aralik_adi(istek["aralik"]))
    ad_bildir(ad)
    listeler, baslar = [], []
    for i, b in enumerate(bicimler):
        try:
            metin, taban = getir(b["url"], b.get("http_headers"), cerez)
        except urllib.error.HTTPError as e:
            deneme["yasak"] = e.code in (401, 403, 410)
            return {"tur": "hata", "mesaj": c("Çalma listesi alınamadı: ") + str(e)}
        if DRM_LISTE.search(metin):
            return drm_hatasi()
        kirpik = kirp(metin, taban, bas, son, 0 if kalite == "ses" else PAY)
        if kirpik is None:
            return None
        yol = os.path.join(gecici, f"liste{i}.m3u8")
        with open(yol, "w", encoding="utf-8") as f:
            f.write(kirpik[0])
        listeler.append((yol, b))
        baslar.append(kirpik[1])
    parcalar = []
    for i, (yol, b) in enumerate(listeler):
        k = [sys.executable, "-X", "utf8", "-m", "yt_dlp", "--enable-file-urls", "--concurrent-fragments", "16",
             "--fixup", "never",  # aşağıda zaten ffmpeg'den geçiyor; altyazı izli yayınlarda ara düzeltme hata veriyor
             "--ffmpeg-location", ffmpeg_bul(), "-o", os.path.join(gecici, f"parca{i}.%(ext)s")] + ILERLEME + PARCA_AYARI
        for baslik, deger in (b.get("http_headers") or {}).items():
            k += ["--add-headers", f"{baslik}:{deger}"]
        if cerez:
            k += ["--cookies", cerez]
        n = len(listeler)
        kod, dosya, satirlar = calistir(k + ["--", pathlib.Path(yol).as_uri()], lambda y, h, i=i: yaz(
            {"tur": "ilerleme", "yuzde": f"{(i * 100 + (float(y.rstrip('%') or 0) if y[:1].isdigit() else 0)) / n:.1f}%",
             "hiz": h}))
        if kod != 0 or not dosya:
            return {"tur": "hata", "mesaj": "\n".join(satirlar)[-800:] or c("yt-dlp çıkış kodu ") + str(kod)}
        parcalar.append(dosya)

    hedef = os.path.join(KLASOR, ad + (".mp3" if kalite == "ses" else ".mp4"))
    k = [ffmpeg_bul(), "-y", "-hide_banner", "-loglevel", "error"]
    # Görüntü ve ses listelerinin parça sınırları farklıdır; ffmpeg her girdiyi sıfırdan başlatır.
    # Aradaki fark geri eklenmezse ses birkaç saniyeye kadar kayar.
    for p, b in zip(parcalar, baslar):
        k += ["-itsoffset", f"{b - min(baslar):.3f}", "-i", p]
    if kalite == "ses":
        k += ["-vn", "-c:a", "libmp3lame", "-q:a", "2"]
    else:
        for i in range(len(parcalar)):
            k += ["-map", f"{i}:v?", "-map", f"{i}:a?"]
        k += ["-c", "copy", "-movflags", "+faststart"]
    r = subprocess.run(k + [hedef], capture_output=True, text=True, encoding="utf-8", errors="replace",
                       creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if r.returncode != 0:
        return {"tur": "hata", "mesaj": c("Birleştirme olmadı: ") + r.stderr[-600:]}
    if kalite != "ses" and kirpik[2] > min(baslar):
        basi_duzelt(hedef, kirpik[2] - min(baslar), kirpik[3] - kirpik[2], gecici)
    shutil.rmtree(gecici, ignore_errors=True)
    return {"tur": "bitti", "dosya": hedef}


def indir(istek, cerez):
    if korumali_hls(istek, cerez):
        return drm_hatasi()
    kalite = istek.get("kalite") if istek.get("kalite") in BICIM else "en_iyi"
    aralik = istek.get("aralik") or {}
    ek_ad, pay = "", 0
    if aralik.get("bas") or aralik.get("son"):
        bas, son = sure_coz(aralik.get("bas")), sure_coz(aralik.get("son"))
        k = yt_dlp_ortak(istek, kalite) + ["-J"] + (["--cookies", cerez] if cerez else []) + ["--", istek["url"]]
        r = subprocess.run(k, capture_output=True, text=True, encoding="utf-8", errors="replace",
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        if r.returncode != 0:
            deneme["yasak"] = bool(YASAK.search(r.stderr))
            return {"tur": "hata", "mesaj": r.stderr.strip()[-800:]}
        bilgi = json.loads(r.stdout)
        sonuc = hls_aralik(istek, kalite, bilgi, cerez)
        if sonuc:
            return sonuc
        # HLS değil (YouTube, düz mp4...): ffmpeg yalnız o aralığı çeker; tek bağlantı ama gereksiz kısım inmez.
        ek_ad = aralik_adi(aralik)
        komut = komut_kur(istek, kalite, None, ek_ad)
        toplam = bilgi.get("duration") or 0
        bas = max(toplam + bas, 0) if bas is not None and bas < 0 else (bas or 0)
        son = toplam + son if son is not None and son < 0 else son
        if kalite != "ses":
            pay = min(PAY, bas)
        komut += ["--download-sections", f"*{bas - pay}-{son if son is not None else 'inf'}"]
    else:
        youtube = YOUTUBE.match(istek["url"])
        komut = komut_kur(istek, kalite, None if youtube else aria2c_bul())
        if youtube:  # dosyayı parçalara böldürür; --concurrent-fragments bunları paralel indirir
            komut += ["--extractor-args", "youtube:formats=dashy", "--concurrent-fragments", "8"]
    if cerez:
        komut += ["--cookies", cerez]
    kod, dosya, satirlar = calistir(komut + ["--", istek["url"]],
                                    lambda y, h: yaz({"tur": "ilerleme", "yuzde": y, "hiz": h}))
    if kod == 0 and dosya:
        if pay:
            basi_duzelt(dosya, pay, son - bas if son is not None else float("inf"), yarim_klasoru(istek))
        shutil.rmtree(yarim_klasoru(istek), ignore_errors=True)
        return {"tur": "bitti", "dosya": dosya}
    return {"tur": "hata", "mesaj": "\n".join(satirlar)[-800:] or c("yt-dlp çıkış kodu ") + str(kod)}


def israrla_indir(istek):
    """Bağlantı koparsa bekleyip, imza dolarsa (403) eklentiden yeni bağlantı alıp kaldığı yerden yeniden dener.
    Üst üste 3 deneme hiçbir şey indirmeden biterse vazgeçer."""
    if DRM_SITE.match(istek["url"]):
        return drm_hatasi()
    bos = 0
    while True:
        deneme.update(yasak=False, ilerledi=False)
        cerez = cerez_dosyasi(istek["cerezler"]) if istek.get("cerezler") else None
        try:
            sonuc = indir(istek, cerez)
        finally:
            if cerez:
                os.remove(cerez)
        if IPTAL.is_set():
            return sonuc
        if istek.get("canli"):  # canlı kayıt yeniden denenmez: bitti ya da durduruldu, o ana kadarki kısım kaydedilir
            return sonuc if sonuc["tur"] == "bitti" else kaydi_kurtar()
        if sonuc["tur"] != "hata":
            return sonuc
        if sonuc == drm_hatasi() or DRM_HATASI.search(sonuc["mesaj"]) or (istek.get("drm") and not deneme["ilerledi"]):
            return drm_hatasi()
        bos = 0 if deneme["ilerledi"] else bos + 1
        if bos >= 3:
            return sonuc
        # YouTube sayfasında yeniden denemek yeter: yt-dlp her denemede taze bağlantı alır, inen kısım korunur.
        if deneme["yasak"] and not YOUTUBE.match(istek["url"]):
            sayfa_akisi = not istek.get("dogrudan")
            if not istek.get("sayfa") or (sayfa_akisi and (
                    istek.get("sekmeId") is None or istek["url"] != istek["sayfa"] or deneme["ilerledi"])):
                return sonuc
            yaz({"tur": "ilerleme", "yuzde": "", "hiz": c("bağlantı yenileniyor…")})
            yaz({"tur": "yenile", "sayfaAkisi": sayfa_akisi})
            yeni = GELEN.get()
            if not yeni.get("url"):
                return {"tur": "hata", "mesaj": c("Bağlantı yenilenemedi: ") + yeni.get("hata", "")}
            istek.update(url=yeni["url"], basliklar=yeni.get("basliklar", {}), dogrudan=True,
                         cerezler=yeni.get("cerezler", istek.get("cerezler", [])))
        else:
            if re.search(r"Unsupported URL|HTTP Error (400|404)\b", sonuc.get("mesaj", ""), re.I):
                return sonuc
            for kalan in range(30, 0, -1):
                if IPTAL.is_set():
                    return sonuc
                yaz({"tur": "ilerleme", "yuzde": "", "hiz": c("bağlantı koptu, {} sn sonra yeniden denenecek").format(kalan)})
                time.sleep(1)


def sil(kimlik):
    """İptal edilen indirmenin yarım dosyaları. Süreç yeni kapanıyorsa dosyalar bir süre kilitli kalabilir."""
    yol = os.path.join(YARIM, kimlik)
    for _ in range(20):
        shutil.rmtree(yol, ignore_errors=True)
        if not os.path.exists(yol):
            return
        time.sleep(1)


def kes(k):
    """İndirilmiş dosyanın [bas, son] bölümünü yeniden kodlamadan yeni dosyaya yazar (kesim en yakın ana kareye düşer)."""
    yol = os.path.abspath(k.get("dosya") or "")
    if not indirilen_mi(yol):
        return {"tur": "hata", "mesaj": c("Dosya bulunamadı (taşınmış ya da silinmiş olabilir).")}
    try:
        bas, son = sure_coz(k.get("bas")), sure_coz(k.get("son"))
    except ValueError:
        return {"tur": "hata", "mesaj": c("Zaman anlaşılamadı. Örnek: 1:30:00 ya da sondan saymak için -40:00")}
    ffmpeg = ffmpeg_bul()
    bilgi = subprocess.run([ffmpeg, "-hide_banner", "-i", yol], capture_output=True, text=True, encoding="utf-8",
                           errors="replace", creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).stderr
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", bilgi)
    if not m:
        return {"tur": "hata", "mesaj": c("Videonun süresi okunamadı.")}
    toplam = int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])
    bas = 0 if bas is None else (toplam + bas if bas < 0 else bas)
    son = toplam if son is None else (toplam + son if son < 0 else son)
    bas, son = max(bas, 0), min(son, toplam)
    if son <= bas:
        return {"tur": "hata", "mesaj": c("Bitiş başlangıçtan sonra olmalı.")}
    kok, uzanti = os.path.splitext(yol)
    hedef = f"{kok} {aralik_adi(k)}{uzanti}"
    r = temiz_kes(yol, bas, son - bas, hedef)
    if r.returncode != 0 or not os.path.isfile(hedef) or os.path.getsize(hedef) == 0:
        return {"tur": "hata", "mesaj": c("Kesilemedi: ") + r.stderr[-600:]}
    if k.get("sil"):
        os.remove(yol)
    return {"tur": "bitti", "dosya": hedef}


def adb_bul():
    yerel = os.path.join(os.environ.get("LOCALAPPDATA", ""), "Android", "Sdk", "platform-tools", "adb.exe")
    return shutil.which("adb") or (yerel if os.path.isfile(yerel) else None)


TELEFON_KLASORU = "/sdcard/Download/Video"


def telefona(dosya):
    """Dosyayı USB ile bağlı Android telefonun İndirilenler/Video klasörüne adb push ile gönderir."""
    yol = os.path.abspath(dosya or "")
    if not indirilen_mi(yol):
        return {"tur": "hata", "mesaj": c("Dosya bulunamadı (taşınmış ya da silinmiş olabilir).")}
    adb = adb_bul()
    if not adb:
        return {"tur": "hata", "mesaj": c("adb bulunamadı (Android platform-tools kurulu olmalı).")}
    gizli = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    calis = lambda *a, **k: subprocess.run([adb, *a], capture_output=True, text=True, encoding="utf-8",
                                           errors="replace", creationflags=gizli, **k)
    cihazlar = [s.split()[0] for s in calis("devices").stdout.splitlines()[1:] if s.strip().endswith("device")]
    if not cihazlar:
        return {"tur": "hata", "mesaj": c("Telefon bulunamadı: kabloyla bağla, telefonda USB hata ayıklama açık ve "
                                          "bu bilgisayara izin verilmiş olmalı.")}
    seri = cihazlar[0]
    hedef = f"{TELEFON_KLASORU}/{os.path.basename(yol)}"
    tirnak = "'" + hedef.replace("'", "'\\''") + "'"  # uzak kabuk için tek tırnak
    calis("-s", seri, "shell", f"mkdir -p {TELEFON_KLASORU}")
    toplam = os.path.getsize(yol)
    p = subprocess.Popen([adb, "-s", seri, "push", yol, hedef], stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         text=True, encoding="utf-8", errors="replace", creationflags=gizli)
    bas = time.time()
    try:
        while p.poll() is None:
            time.sleep(2)
            boy = calis("-s", seri, "shell", f"stat -c %s {tirnak}").stdout.strip()
            if boy.isdigit():
                gecen = max(time.time() - bas, 0.1)
                yaz({"tur": "ilerleme", "yuzde": f"{100 * int(boy) / toplam:.1f}%",
                     "hiz": f"{int(boy) / gecen / 1048576:.1f} MB/s"})
    except OSError:  # İptal: eklenti bağlantıyı kapattı
        p.kill()
        calis("-s", seri, "shell", f"rm -f {tirnak}")
        raise
    cikti = p.stdout.read()
    boy = calis("-s", seri, "shell", f"stat -c %s {tirnak}").stdout.strip()
    if p.returncode != 0 or boy != str(toplam):
        return {"tur": "hata", "mesaj": c("Gönderilemedi: ") + cikti.strip()[-400:]}
    # Galeride görünsün diye telefona yeni dosyayı bildir.
    uri = "file://" + urllib.parse.quote(hedef)
    calis("-s", seri, "shell", f"am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d '{uri}'")
    return {"tur": "bitti", "dosya": yol}


ISTEK = {}


def main():
    if os.name == "nt":
        import msvcrt
        msvcrt.setmode(sys.stdin.fileno(), os.O_BINARY)
        msvcrt.setmode(sys.stdout.fileno(), os.O_BINARY)
        girisi_ayir()
    istek = oku()
    diller.dil = istek.get("dil") or "tr"
    if "ac" in istek:  # "Klasörde göster": yalnız indirme klasöründeki dosyalar
        yol = os.path.abspath(istek["ac"])
        if indirilen_mi(yol):
            subprocess.Popen(f'explorer /select,"{yol}"')
        elif istek["ac"] == "klasor":
            os.makedirs(KLASOR, exist_ok=True)
            subprocess.Popen(["explorer", KLASOR])
        yaz({"tur": "tamam"})
        return
    if "kes" in istek:
        yaz(kes(istek["kes"]))
        return
    if "telefon" in istek:
        yaz(telefona(istek["telefon"]))
        return
    if istek.get("kapat"):
        subprocess.run(["shutdown", "/s", "/t", "120"], capture_output=True)
        yaz({"tur": "tamam"})
        return
    if istek.get("kapatma_iptal"):
        subprocess.run(["shutdown", "/a"], capture_output=True)
        yaz({"tur": "tamam"})
        return
    if not re.fullmatch(r"[a-z0-9]{4,24}", str(istek.get("kimlik") or istek.get("sil") or "")):
        yaz({"tur": "hata", "mesaj": c("İndirme kimliği eksik (eklentiyi yenile).")})
        return
    if istek.get("sil"):
        sil(istek["sil"])
        yaz({"tur": "tamam"})
        return
    url = istek.get("url", "")
    if not re.match(r"https?://", url):
        yaz({"tur": "hata", "mesaj": c("Geçersiz bağlantı: ") + url})
        return
    try:
        aralik = istek.get("aralik") or {}
        sure_coz(aralik.get("bas")), sure_coz(aralik.get("son"))
    except ValueError:
        yaz({"tur": "hata", "mesaj": c("Zaman anlaşılamadı. Örnek: 1:30:00 ya da sondan saymak için -40:00")})
        return
    os.makedirs(KLASOR, exist_ok=True)
    if os.name == "nt":  # indirme sürerken bilgisayar uyumasın (süreç bitince kendiliğinden kalkar)
        import ctypes
        ctypes.windll.kernel32.SetThreadExecutionState(0x80000000 | 0x00000001)  # ES_CONTINUOUS | ES_SYSTEM_REQUIRED
        os.makedirs(YARIM, exist_ok=True)
        ctypes.windll.kernel32.SetFileAttributesW(YARIM, 0x2)  # gizli: video klasöründe yarım dosyalar görünmesin
    ISTEK.update(istek)
    ISTEK.pop("canli", None)  # her denemede yt-dlp yeniden söyler
    threading.Thread(target=dinle, daemon=True).start()
    sonuc = israrla_indir(ISTEK)
    if not IPTAL.is_set():
        yaz(sonuc)
    os._exit(0)  # dinle() hâlâ okumada: normal çıkış Python'u "could not acquire lock" ile çökertiyor


if __name__ == "__main__":
    main()
