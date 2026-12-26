// Sekmelerdeki ağ isteklerinden video akışlarını (HLS m3u8, DASH mpd, mp4/webm dosyaları) yakalar,
// pencereden gelen "indir" isteğini sıraya koyar, sırası gelince yardımcı programa (yt-dlp) iletir.
// Service worker uyuyup uyanabilir: bulunan videolar chrome.storage.session'da; indirmeler (sıra, yarım kalanlar)
// tarayıcı/bilgisayar kapanınca da kalsın diye chrome.storage.local'da.
importScripts("diller.js");
const YARDIMCI = "com.video_indirici.yardimci";
const EN_AZ_BOYUT = 1024 * 1024; // daha küçük video dosyaları reklam/önizleme parçasıdır
const PARCA = /\.(ts|m4s|m4f|aac|vtt|key)$/; // HLS/DASH parçaları: tek başına işe yaramaz
const DOSYA = /\.(mp4|webm|mkv|mov|flv|m4v|avi|3gp)$/;

let durum; // { medya: {sekmeId: [..]}, indirmeler: {id: {durum: sirada|suruyor|bitti|hata, istek, ..}} }
const hazir = Promise.all([chrome.storage.session.get("medya"), chrome.storage.local.get("indirmeler"), dilHazir]).then(([s, l]) => {
  durum = { medya: s.medya || {}, indirmeler: l.indirmeler || {} };
  // Service worker yeni başladıysa "sürüyor" görünenlerin bağlantısı yoktur: tarayıcı kapanmış ya da çökmüş.
  for (const i of Object.values(durum.indirmeler)) {
    if (i.durum === "suruyor") Object.assign(i, { durum: "hata", hiz: "", mesaj: t("yaridaKaldi") });
    if (i.telefonSuruyor) Object.assign(i, { telefon: "", telefonSuruyor: false });
  }
});
const kaydet = () => Promise.all([chrome.storage.session.set({ medya: durum.medya }),
  chrome.storage.local.set({ indirmeler: durum.indirmeler })]);
const portlar = new Map(); // indirme id → native port (yalnız bellekte; açık port service worker'ı uyutmaz)
const istekBasliklari = new Map(); // requestId → Referer/Origin/User-Agent

function rozet(sekmeId) {
  const n = (durum.medya[sekmeId] || []).length;
  chrome.action.setBadgeText({ tabId: sekmeId, text: n ? String(n) : "" }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId: sekmeId, color: "#1a73e8" }).catch(() => {});
}

function medyaTuru(url, ct) {
  let yol;
  try { yol = new URL(url).pathname.toLowerCase(); } catch { return null; }
  ct = (ct || "").toLowerCase().split(";")[0].trim();
  if (yol.endsWith(".m3u8") || ct.includes("mpegurl")) return "HLS";
  if (yol.endsWith(".mpd") || ct === "application/dash+xml") return "DASH";
  if (PARCA.test(yol) || ct === "video/mp2t" || ct === "video/iso.segment") return null;
  const uzanti = yol.match(DOSYA);
  if (uzanti) return uzanti[1].toUpperCase();
  if (ct.startsWith("video/")) return ct.slice(6).toUpperCase();
  return null;
}

function toplamBoyut(basliklar) {
  const bul = (ad) => basliklar.find((b) => b.name.toLowerCase() === ad)?.value;
  const aralik = bul("content-range")?.match(/\/(\d+)$/); // "bytes 0-1023/987654321"
  return aralik ? +aralik[1] : +(bul("content-length") || 0);
}

const ISTEK = { urls: ["<all_urls>"], types: ["xmlhttprequest", "media", "other"] };

chrome.webRequest.onSendHeaders.addListener((d) => {
  if (d.tabId < 0) return;
  const b = {};
  for (const h of d.requestHeaders || []) {
    const ad = h.name.toLowerCase();
    if (ad === "referer") b.Referer = h.value;
    else if (ad === "origin") b.Origin = h.value;
    else if (ad === "user-agent") b["User-Agent"] = h.value;
  }
  istekBasliklari.set(d.requestId, b);
}, ISTEK, ["requestHeaders", "extraHeaders"]);

chrome.webRequest.onHeadersReceived.addListener(async (d) => {
  const basliklar = istekBasliklari.get(d.requestId) || {};
  istekBasliklari.delete(d.requestId);
  if (d.tabId < 0 || (d.statusCode !== 200 && d.statusCode !== 206)) return;
  // YouTube parçaları işe yaramaz; YouTube'u "Bu sayfayı indir" yt-dlp ile alır.
  if (/(^|\.)googlevideo\.com$/.test(new URL(d.url).hostname)) return;
  const ct = d.responseHeaders.find((h) => h.name.toLowerCase() === "content-type")?.value;
  const tur = medyaTuru(d.url, ct);
  if (!tur) return;
  const boyut = toplamBoyut(d.responseHeaders);
  if (tur !== "HLS" && tur !== "DASH" && boyut && boyut < EN_AZ_BOYUT) return;
  await hazir;
  const liste = (durum.medya[d.tabId] ||= []);
  const onceki = liste.find((m) => m.url === d.url);
  if (onceki) {
    onceki.basliklar = basliklar;
    kaydet();
    return;
  }
  liste.push({ url: d.url, tur, boyut, basliklar });
  if (liste.length > 40) liste.shift();
  rozet(d.tabId);
  kaydet();
}, ISTEK, ["responseHeaders"]);

const unut = (d) => istekBasliklari.delete(d.requestId);
chrome.webRequest.onErrorOccurred.addListener(unut, ISTEK);
chrome.webRequest.onCompleted.addListener(unut, ISTEK);

// Sekme yeni sayfaya geçince eski sayfanın listesi silinir.
chrome.webRequest.onBeforeRequest.addListener(async (d) => {
  await hazir;
  if (durum.medya[d.tabId]) { delete durum.medya[d.tabId]; rozet(d.tabId); kaydet(); }
}, { urls: ["<all_urls>"], types: ["main_frame"] });

chrome.tabs.onRemoved.addListener(async (sekmeId) => {
  await hazir;
  delete durum.medya[sekmeId];
  kaydet();
});

async function cerezler(url, sayfa) {
  // YouTube'a çerez vermek yt-dlp'nin girişsiz çalışan yolunu bozabiliyor.
  if (/youtube\.com|youtu\.be/.test(url + (sayfa || ""))) return [];
  const hepsi = [];
  for (const u of [url, sayfa]) if (u) hepsi.push(...(await chrome.cookies.getAll({ url: u }).catch(() => [])));
  const gorulen = new Set();
  return hepsi.filter((c) => {
    const k = c.domain + c.path + c.name;
    return gorulen.has(k) ? false : gorulen.add(k);
  });
}

// Sayfanın içinde çalışır: şifreli (DRM) oynatılan video var mı?
function korumaliMi() {
  return [...document.querySelectorAll("video")].some((v) => v.mediaKeys);
}

// Pencereden gelen isteği sıraya koyar. Kalite, sayfa ve başlık şimdiden saklanır: "Devam et" aynısını yeniden gönderir.
async function siraya({ url, dogrudan, basliklar = {}, sekmeId, aralik = {} }) {
  await hazir;
  const sekme = sekmeId != null ? await chrome.tabs.get(sekmeId).catch(() => null) : null;
  basliklar = { ...basliklar };
  if (dogrudan && !basliklar.Referer && sekme?.url) basliklar.Referer = sekme.url;
  let { kalite = "en_iyi" } = await chrome.storage.local.get("kalite");
  const aciklama = kalite === "aciklama"; // 720p, yanında açıklama metni
  if (aciklama) kalite = "720";
  // Korumalı oynatıcı (DRM) açık mı? İndirme olmazsa nedeni kullanıcıya söylenir. YouTube bunu korumasız videoda da açabiliyor.
  const drm = !!sekme && !/(^|\.)youtube\.com$/.test(new URL(sekme.url || "about:blank").hostname) &&
    (await chrome.scripting.executeScript({ target: { tabId: sekme.id, allFrames: true }, func: korumaliMi }).catch(() => [])).some((r) => r.result);
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const bolum = aralik.bas || aralik.son ? ` (${aralik.bas || t("bas")} – ${aralik.son || t("son")})` : "";
  durum.indirmeler[id] = { ad: ((dogrudan && sekme?.title) || (url === sekme?.url && sekme?.title) || url) + bolum,
    durum: "sirada", yuzde: 0, hiz: "", zaman: Date.now(),
    istek: { url, dogrudan, kalite, basliklar, aralik, sekmeId, aciklama: aciklama && !dogrudan, drm, baslik: sekme?.title || "", sayfa: /^https?:/.test(sekme?.url || "") ? sekme.url : "" } };
  await kaydet();
  sirayiYurut();
}

// Aynı anda tek indirme: hepsi aynı hattı paylaşır, biri bitince sıradaki başlar.
// Canlı yayın kaydı saatlerce sürebilir ve az hat kullanır: sırayı tutmaz.
// biriBitti: bir indirme az önce bitti; sıra da boşsa ve kutu işaretliyse bilgisayar kapatılır.
async function sirayiYurut(biriBitti = false) {
  await hazir;
  if ([...portlar.keys()].some((id) => !durum.indirmeler[id]?.canli)) return;
  const sira = Object.entries(durum.indirmeler).filter(([, i]) => i.durum === "sirada").sort((a, b) => a[1].zaman - b[1].zaman);
  if (sira.length) return baslat(sira[0][0]);
  const { kapat } = await chrome.storage.local.get("kapat");
  if (kapat && biriBitti && !portlar.size) {
    await chrome.storage.local.set({ kapat: false }); // tek seferlik
    chrome.runtime.sendNativeMessage(YARDIMCI, { kapat: true });
    chrome.notifications.create("kapat", { type: "basic", iconUrl: "simge.png", requireInteraction: true,
      title: t("kapanacak"), message: t("kapanacakNot") });
  }
}

async function baslat(id) {
  const kayit = durum.indirmeler[id];
  const istek = kayit.istek;
  Object.assign(kayit, { durum: "suruyor", hiz: "", mesaj: "" });
  kaydet();
  const port = chrome.runtime.connectNative(YARDIMCI);
  portlar.set(id, port);
  const guncelle = (yeni) => { Object.assign(durum.indirmeler[id], yeni); kaydet(); };
  const bitir = () => { portlar.delete(id); port.disconnect(); sirayiYurut(true); };
  port.onMessage.addListener(async (m) => {
    if (m.tur === "ilerleme") {
      const y = parseFloat(m.yuzde);
      guncelle({ yuzde: isNaN(y) ? durum.indirmeler[id].yuzde : y, hiz: m.hiz === "Unknown B/s" ? "" : m.hiz });
    } else if (m.tur === "ad") {
      if (!durum.indirmeler[id].canli) istek.ad = m.ad; // devam ederken dosya adı değişmesin
      kaydet();
    } else if (m.tur === "canli") {
      delete istek.ad; // yeniden kayıtta yeni dosya açılsın, eskisinin üstüne yazılmasın
      guncelle({ canli: true });
      sirayiYurut(); // sıradaki indirmeler kaydı beklemesin
    } else if (m.tur === "yenile") {
      try {
        const yeni = m.sayfaAkisi ? await sekmeAkisi(istek) : await tazeBaglanti(istek);
        const basliklar = { ...(yeni.basliklar || {}) };
        const taze = await cerezler(yeni.url, istek.sayfa);
        Object.assign(istek, { url: yeni.url, basliklar, dogrudan: true });
        kaydet();
        port.postMessage({ url: yeni.url, basliklar, cerezler: taze });
      } catch (e) {
        port.postMessage({ hata: e.message });
      }
    } else if (m.tur === "bitti") {
      guncelle({ durum: "bitti", yuzde: 100, hiz: "", dosya: m.dosya, ad: m.dosya.split("\\").pop() });
      bildir(id, t("indirildi"), durum.indirmeler[id].ad + "\n" + t("tikla"));
      bitir();
    } else {
      guncelle({ durum: "hata", hiz: "", mesaj: m.mesaj });
      bildir(id, t("indirilemedi"), m.mesaj.split("\n").pop());
      bitir();
    }
  });
  port.onDisconnect.addListener(() => {
    if (!portlar.has(id)) return; // bitti, hata ya da iptal zaten işlendi
    portlar.delete(id);
    guncelle({ durum: "hata", hiz: "", mesaj: durum.indirmeler[id].yuzde ? t("yaridaKapandi")
      : t("calismadi", chrome.runtime.lastError?.message || t("koptu")) });
    sirayiYurut(true);
  });
  port.postMessage({ ...istek, dil, kimlik: id, cerezler: await cerezler(istek.url, istek.sayfa) });
}

// İmzalı bağlantının süresi dolunca: sayfayı arka planda açar, oynatır, yakalanan yeni akış bağlantısını döndürür.
async function sekmeAkisi(istek) {
  const sekme = istek.sekmeId != null && await chrome.tabs.get(istek.sekmeId).catch(() => null);
  if (!sekme || sekme.url !== istek.url || sekme.pendingUrl)
    throw new Error(t("redSekme"));
  const liste = durum.medya[sekme.id] || [];
  if (!liste.length) throw new Error(t("redOynat"));
  if (liste.length !== 1) throw new Error(t("cokAkis"));
  return liste[0];
}

async function tazeBaglanti(istek) {
  const sekme = await chrome.tabs.create({ url: istek.sayfa, active: false });
  chrome.tabs.update(sekme.id, { muted: true }).catch(() => {});
  const eski = new URL(istek.url);
  const tur = medyaTuru(istek.url);
  const dosyaAdi = (u) => u.pathname.split("/").pop();
  try {
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      await chrome.scripting.executeScript({ target: { tabId: sekme.id, allFrames: true }, func: oynat }).catch(() => {});
      const adaylar = (durum.medya[sekme.id] || []).filter((m) => !tur || m.tur === tur);
      // Aynı yoldaki kalite seçenekleri yalnız sorguda ayrışabilir (ör. ?resolution=508x678&expires=..):
      // eskisiyle en çok ortak sorgu değeri olanı al ki dosyaya başka çözünürlükte parça eklenmesin.
      const ortak = (m) => [...new URL(m.url).searchParams].filter(([k, v]) => eski.searchParams.get(k) === v).length;
      const ayniYol = adaylar.filter((m) => new URL(m.url).pathname === eski.pathname).sort((a, b) => ortak(b) - ortak(a));
      const ayni = ayniYol[0] || adaylar.find((m) => dosyaAdi(new URL(m.url)) === dosyaAdi(eski));
      if (ayni) return ayni;
      if (adaylar.length && i >= 8) return adaylar[0]; // yol değişmiş olabilir: sayfanın ilk akışı
    }
    throw new Error(t("videoYok"));
  } finally {
    chrome.tabs.remove(sekme.id).catch(() => {});
  }
}

// Bitmiş dosyayı kabloyla bağlı telefona gönderir (yardımcı adb kullanır). Durum satırın altında görünür.
const telefonPortlari = new Map();
function telefonaGonder(id) {
  const kayit = durum.indirmeler[id];
  if (!kayit?.dosya || telefonPortlari.has(id)) return;
  const guncelle = (telefon, telefonSuruyor = false) => {
    if (durum.indirmeler[id]) { Object.assign(durum.indirmeler[id], { telefon, telefonSuruyor }); kaydet(); }
  };
  guncelle(t("telGidiyor") + "…", true);
  const port = chrome.runtime.connectNative(YARDIMCI);
  telefonPortlari.set(id, port);
  port.onMessage.addListener((m) => {
    if (m.tur === "ilerleme") return guncelle(`${t("telGidiyor")} ${Math.floor(parseFloat(m.yuzde) || 0)}% · ${m.hiz}`, true);
    telefonPortlari.delete(id);
    port.disconnect();
    guncelle(m.tur === "bitti" ? t("telGitti") : t("telGitmedi", m.mesaj));
  });
  port.onDisconnect.addListener(() => {
    if (!telefonPortlari.delete(id)) return;
    guncelle(t("telGitmedi", t("yaridaKapandi")));
  });
  port.postMessage({ telefon: kayit.dosya, dil });
}

// Sayfanın içinde çalışır: oynatıcıyı başlatır ki akış isteği gitsin.
function oynat() {
  for (const v of document.querySelectorAll("video")) { v.muted = true; v.play?.().catch(() => {}); }
  document.querySelector("#play_button, .vjs-big-play-button, .plyr__control--overlaid, .jw-icon-display, .fp-play, " +
    'button[aria-label*="play" i], button[title*="play" i], button[class*="play" i]')?.click();
}

function bildir(id, baslik, mesaj) {
  chrome.notifications.create(id, { type: "basic", iconUrl: "simge.png", title: baslik, message: mesaj });
}

chrome.notifications.onClicked.addListener(async (id) => {
  await hazir;
  if (id === "kapat") chrome.runtime.sendNativeMessage(YARDIMCI, { kapatma_iptal: true });
  const dosya = durum.indirmeler[id]?.dosya;
  if (dosya) chrome.runtime.sendNativeMessage(YARDIMCI, { ac: dosya });
  chrome.notifications.clear(id);
});

// Pencereden (pencere.js) gelen istekler.
chrome.runtime.onMessage.addListener(async (m) => {
  await hazir;
  if (m.indir) siraya(m.indir);
  else if (m.ac) chrome.runtime.sendNativeMessage(YARDIMCI, { ac: m.ac });
  else if (m.iptal) { // iptal: yarım dosyalar da silinir (sonradan devam edilmeyecek)
    const port = portlar.get(m.iptal);
    portlar.delete(m.iptal);
    port?.disconnect();
    delete durum.indirmeler[m.iptal];
    await kaydet();
    chrome.runtime.sendNativeMessage(YARDIMCI, { sil: m.iptal });
    sirayiYurut();
  } else if (m.bitir) { // canlı kayıt: o ana kadarki kısım kaydedilir
    portlar.get(m.bitir)?.postMessage({ bitir: true });
    Object.assign(durum.indirmeler[m.bitir], { hiz: t("kayitBitiyor") });
    kaydet();
  } else if (m.telefon) {
    telefonaGonder(m.telefon);
  } else if (m.devam) {
    Object.assign(durum.indirmeler[m.devam], { durum: "sirada", mesaj: "", zaman: Date.now() });
    await kaydet();
    sirayiYurut();
  } else if (m.kes) { // inmiş dosyadan bölüm ayırma: yeni satır olarak görünür
    const { id, bas, son, sil } = m.kes;
    const kaynak = durum.indirmeler[id];
    const yeniId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    durum.indirmeler[yeniId] = { ad: `${kaynak.ad} (${bas || t("bas")} – ${son || t("son")})`, durum: "suruyor", yuzde: 0,
      hiz: t("kesiliyor"), zaman: Date.now() };
    await kaydet();
    const c = await chrome.runtime.sendNativeMessage(YARDIMCI, { kes: { dosya: kaynak.dosya, bas, son, sil }, dil })
      .catch((e) => ({ tur: "hata", mesaj: e.message }));
    if (c.tur === "bitti") {
      Object.assign(durum.indirmeler[yeniId], { durum: "bitti", yuzde: 100, hiz: "", dosya: c.dosya, ad: c.dosya.split("\\").pop() });
      if (sil) delete durum.indirmeler[id];
    } else Object.assign(durum.indirmeler[yeniId], { durum: "hata", hiz: "", mesaj: c.mesaj });
    kaydet();
  } else if (m.temizle) { // yalnız bitenler; yarıda kalanlar "Devam et" için durur (onları İptal siler)
    for (const [id, i] of Object.entries(durum.indirmeler)) if (i.durum === "bitti") delete durum.indirmeler[id];
    kaydet();
  }
});

hazir.then(() => { kaydet(); sirayiYurut(); }); // tarayıcı açılınca sıradakiler kaldığı yerden sürer
// Tarayıcı, açık sayfası olmayan eklentinin sürecini "boşta" önceliğine düşürür; işlemci başka programlarla doluyken
// pencere 10-20 sn açılmaz. Gizli boş sayfa süreci normal öncelikte tutar (varsa createDocument hata verir, sorun değil).
chrome.offscreen?.createDocument({ url: "gizli.html", reasons: ["WORKERS"], justification: "Keeps the popup fast under CPU load" })
  .catch(() => {});
// "Hepsi bitince kapat" bir oturumluk: günler sonra yapılan bir indirme bilgisayarı kapatmasın.
chrome.runtime.onStartup.addListener(() => chrome.storage.local.set({ kapat: false }));
