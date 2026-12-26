const $ = (id) => document.getElementById(id);
const gonder = (m) => chrome.runtime.sendMessage(m);
let sekme;

// Çizgi simgeler: lucide (https://lucide.dev, ISC).
const SIMGE = {
  indir: "M12 15V3 M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M7 10l5 5 5-5",
  klasor: "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z",
  film: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z M7 3v18 M3 7.5h4 M3 12h18 M3 16.5h4 M17 3v18 M17 7.5h4 M17 16.5h4",
  kes: "M9 6a3 3 0 1 1-6 0a3 3 0 0 1 6 0 M9 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0 M8.12 8.12 12 12 M20 4 8.12 15.88 M14.8 14.8 20 20",
  telefon: "M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z M12 18h.01",
  kapat: "M18 6 6 18 M6 6l12 12",
  devam: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8 M3 3v5h5",
  dur: "M7 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z",
  ok: "m6 9 6 6 6-6",
};
function simge(ad) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg"), yol = document.createElementNS(NS, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  yol.setAttribute("d", SIMGE[ad]);
  svg.append(yol);
  return svg;
}

// Zaman kutuları: "1:30:00", "90:00", "45", "-1:30:00" (sondan) ya da boş.
const ZAMAN = /^-?\d+(:[0-5]?\d){0,2}(\.\d+)?$/;
function aralikAl() {
  let tamam = true;
  const aralik = {};
  for (const ad of ["bas", "son"]) {
    const deger = $(ad).value.trim();
    const yanlis = deger !== "" && !ZAMAN.test(deger);
    $(ad).classList.toggle("yanlis", yanlis);
    if (yanlis) tamam = false;
    aralik[ad] = deger;
  }
  $("aralikNot").classList.toggle("yanlis", !tamam);
  $("aralikNot").textContent = tamam
    ? t("aralikNot") : t("zamanYanlis");
  sayfaDugmesi(aralik.bas || aralik.son ? "bolumuIndir" : "indir");
  return tamam ? aralik : null;
}

const sayfaDugmesi = (anahtar) => { $("sayfa").lastElementChild.textContent = t(anahtar); };

// Her indirme yolu buradan geçer; aralık yanlışsa hiçbir şey başlamaz. Aralık hatırlanmaz (bir sonrakini kırpmasın).
function indirGonder(istek) {
  const aralik = aralikAl();
  if (!aralik) return false;
  gonder({ indir: { ...istek, aralik } });
  return true;
}

function oge(etiket, sinif, metin) {
  const e = document.createElement(etiket);
  if (sinif) e.className = sinif;
  if (metin != null) e.textContent = metin; // adlar sayfadan gelir: HTML olarak yorumlanmasın
  return e;
}

// Yalnız simgeli düğme: adı ekran okuyucuya, açıklaması ipucuna.
function simgeDugme(ad, isim, ipucu, tikla) {
  const e = oge("button", "simge");
  e.append(simge(ad));
  e.setAttribute("aria-label", isim);
  e.title = ipucu ? `${isim}: ${ipucu}` : isim;
  e.onclick = tikla;
  return e;
}

function boyutYaz(b) {
  if (!b) return "";
  return b >= 1 << 30 ? (b / (1 << 30)).toFixed(2) + " GB" : (b / (1 << 20)).toFixed(1) + " MB";
}

function kisaAd(url) {
  try {
    const u = new URL(url);
    return { ad: decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || u.hostname), host: u.hostname };
  } catch { return { ad: url, host: "" }; }
}

let sonVeri = {}, acikKes = null, kesForm = null; // açık "Kes" formu hangi indirmede

// Bitmiş dosyadan bölüm ayırma formu: Başlangıç/Bitiş (eksi = sondan) ve isteğe bağlı aslını silme.
// İlerleme her saniye listeyi yeniden çizer: form aynı öğe olarak saklanır ki yazılan silinmesin.
function kesFormu(id) {
  if (kesForm?.dataset.id === id) return kesForm;
  const form = (kesForm = oge("form", "kes"));
  form.dataset.id = id;
  const bas = oge("input"), son = oge("input"), sil = oge("input"), dugme = oge("button", "ana", t("kaydet"));
  bas.placeholder = t("kesBas");
  son.placeholder = t("son");
  sil.type = "checkbox";
  const silEtiket = oge("label", "", "");
  silEtiket.append(sil, " " + t("aslini"));
  silEtiket.title = t("asliniNot");
  form.append(bas, son, silEtiket, dugme);
  form.onsubmit = (e) => {
    e.preventDefault();
    let tamam = true;
    for (const k of [bas, son]) {
      const yanlis = k.value.trim() !== "" && !ZAMAN.test(k.value.trim());
      k.classList.toggle("yanlis", yanlis);
      if (yanlis) tamam = false;
    }
    if (!tamam || (!bas.value.trim() && !son.value.trim())) return bas.focus();
    acikKes = null;
    gonder({ kes: { id, bas: bas.value.trim(), son: son.value.trim(), sil: sil.checked } });
  };
  setTimeout(() => { bas.focus(); form.scrollIntoView({ block: "nearest" }); });
  return form;
}

// Etkin sekmede oynatılan videonun şu anki yeri (sn). Sayfanın içinde (her çerçevede) çalışır.
function oynatilanYer() {
  const v = [...document.querySelectorAll("video")].filter((v) => v.currentTime > 0)
    .sort((a, b) => (b.duration || 0) - (a.duration || 0))[0];
  return v ? v.currentTime : null;
}

function saatYaz(sn) {
  sn = Math.floor(sn);
  const s = Math.floor(sn / 3600), d = Math.floor((sn % 3600) / 60), n = sn % 60;
  return (s ? `${s}:${String(d).padStart(2, "0")}` : `${d}`) + `:${String(n).padStart(2, "0")}`;
}

async function suAn(ad) {
  const sonuclar = await chrome.scripting.executeScript({ target: { tabId: sekme.id, allFrames: true }, func: oynatilanYer })
    .catch(() => []);
  const yer = sonuclar.map((r) => r.result).find((x) => x != null);
  if (yer == null) {
    $("aralikNot").textContent = t("oynatilanYok");
    $("aralikNot").classList.add("yanlis");
    return;
  }
  $(ad).value = saatYaz(yer);
  aralikAl();
}

function ciz(veri) {
  sonVeri = veri;
  const { medya = {}, indirmeler = {} } = veri;
  const liste = medya[sekme.id] || [];
  $("bulunanBaslik").textContent = t("bulunan", liste.length);
  // YouTube akışları listelenmez; tarayıcının kendi sayfalarında zaten video olmaz
  $("bulunanBolum").hidden = !liste.length && (/(^|\.)youtube\.com$/.test(sayfaHost()) || !/^https?:/.test(sekme.url || ""));
  const ul = $("bulunan");
  ul.replaceChildren();
  if (!liste.length) ul.append(oge("li", "not", t("bulunanYok")));
  // HLS ana listesi önce gelir; yt-dlp ondan en iyi kaliteyi seçer.
  for (const m of liste) {
    const li = oge("li", "satir");
    const { ad, host } = kisaAd(m.url);
    const akis = m.tur === "HLS" || m.tur === "DASH"; // liste dosyasının boyutu videonunki değil
    const yazilar = oge("div", "yazilar");
    yazilar.title = m.url;
    yazilar.append(oge("span", "ad", ad), oge("div", "bilgi ad", [m.tur, akis ? "" : boyutYaz(m.boyut), host].filter(Boolean).join("  ·  ")));
    const dugme = oge("button", "ikincil", t("indir"));
    dugme.onclick = () => { if (indirGonder({ url: m.url, dogrudan: true, basliklar: m.basliklar, sekmeId: sekme.id })) dugme.textContent = t("basladi"); };
    li.append(yazilar, dugme);
    ul.append(li);
  }

  const kayitlar = Object.entries(indirmeler).sort((a, b) => b[1].zaman - a[1].zaman);
  $("indirmelerBolum").hidden = !kayitlar.length;
  const iu = $("indirmeler");
  const odak = kesForm?.contains(document.activeElement) ? document.activeElement : null;
  iu.replaceChildren();
  for (const [id, i] of kayitlar) {
    const li = oge("li", "indirme " + i.durum + (i.canli && i.durum === "suruyor" ? " canli" : ""));
    const satir = oge("div", "satir");
    const ad = oge("span", "ad", i.ad);
    ad.title = i.dosya || i.ad;
    satir.append(ad);
    if (i.durum === "hata" && i.istek) satir.append(simgeDugme("devam", t("devam"), t("devamNot"), () => gonder({ devam: id })));
    if (i.durum === "suruyor" && i.canli) {
      const dur = simgeDugme("dur", t("kaydiBitir"), t("kaydiBitirNot"), () => gonder({ bitir: id }));
      dur.classList.add("dolu");
      satir.append(dur);
    }
    if (i.durum === "suruyor" || i.durum === "sirada" || i.durum === "hata") {
      const hata = i.durum === "hata";
      satir.append(simgeDugme("kapat", t(hata ? "sil" : "iptal"), t(hata ? "silNot" : "iptalNot"), () => gonder({ iptal: id })));
    } else if (i.dosya) {
      const kes = simgeDugme("kes", t("kes"), t("kesNot"), () => { acikKes = acikKes === id ? null : id; kesForm = null; ciz(sonVeri); });
      kes.classList.toggle("acik", acikKes === id);
      satir.append(kes, simgeDugme("telefon", t("telefona"), t("telefonaNot"), () => gonder({ telefon: id })),
        simgeDugme("klasor", t("goster"), "", () => gonder({ ac: i.dosya })));
    }
    li.append(satir);
    if (i.durum === "suruyor" && !i.canli) {
      const cizgi = oge("div", "cizgi"), dolu = oge("b");
      dolu.style.transform = `scaleX(${(i.yuzde || 0) / 100})`;
      cizgi.append(dolu);
      li.append(cizgi);
    }
    const bilgi = i.durum === "suruyor" ? (i.canli ? `● ${t("canli")} ${i.hiz || t("kaydediliyor")}`
      : `${Math.floor(i.yuzde || 0)}%${i.hiz ? "  ·  " + i.hiz : ""}`)
      : i.durum === "sirada" ? t("sirada") : i.durum === "hata" ? i.mesaj
      : t("indirildi") + (i.telefon ? "  ·  " + i.telefon : "");
    li.append(oge("div", "bilgi", bilgi));
    if (acikKes === id && i.dosya) li.append(kesFormu(id));
    iu.append(li);
  }
  if (odak?.isConnected) odak.focus();
}

const sayfaHost = () => { try { return new URL(sekme.url).hostname.replace(/^www\./, ""); } catch { return ""; } };

// Sayfanın içinde çalışır: videonun kapak resmi ve süresi.
function sayfaBilgisi() {
  const v = [...document.querySelectorAll("video")].sort((a, b) => (b.duration || 0) - (a.duration || 0))[0];
  // YouTube sayfa değiştirince og:image eskisini gösterir; kapak adresi video kimliğinden kurulur.
  const yt = /(^|\.)youtube\.com$/.test(location.hostname);
  const kimlik = yt && (new URLSearchParams(location.search).get("v") || location.pathname.match(/^\/(?:shorts|live)\/([\w-]+)/)?.[1]);
  const resim = kimlik ? `https://i.ytimg.com/vi/${kimlik}/mqdefault.jpg`
    : yt ? "" : document.querySelector('meta[property="og:image"]')?.content || v?.poster || "";
  return { resim: resim && new URL(resim, location.href).href, sure: Number.isFinite(v?.duration) ? v.duration : 0 };
}

// Kapak, pencere göründükten sonra yüklenir: açılışı bekletmesin.
async function kapakGetir() {
  if (document.readyState !== "complete") await new Promise((r) => addEventListener("load", r, { once: true }));
  const [sonuc] = await chrome.scripting.executeScript({ target: { tabId: sekme.id }, func: sayfaBilgisi }).catch(() => []);
  const { resim, sure } = sonuc?.result || {};
  if (sure >= 1) { $("sure").textContent = saatYaz(sure); $("sure").hidden = false; }
  if (!/^https?:/.test(resim || "")) return;
  $("kapak").onload = () => { $("kapak").hidden = false; };
  $("kapak").src = resim;
}

// Sayfadaki sabit metinler: data-t (yazı), data-t-title, data-t-placeholder.
function metinleriYaz() {
  document.documentElement.lang = dil;
  for (const e of document.querySelectorAll("[data-t]")) e.textContent = t(e.dataset.t);
  for (const e of document.querySelectorAll("[data-t-title]")) e.title = t(e.dataset.tTitle);
  for (const e of document.querySelectorAll("[data-t-placeholder]")) e.placeholder = t(e.dataset.tPlaceholder);
  const inebilir = /^https?:/.test(sekme.url || "");
  $("baslik").textContent = inebilir ? sekme.title : t("sayfaYok");
  $("site").textContent = inebilir ? sayfaHost() : t("sayfaYokNot");
  aralikAl();
}

async function baslat() {
  for (const e of document.querySelectorAll("[data-i]")) e.append(simge(e.dataset.i));
  await dilHazir;
  [sekme] = await chrome.tabs.query({ active: true, currentWindow: true });
  metinleriYaz();
  $("dil").value = dil;
  $("dil").onchange = () => {
    dilSec($("dil").value);
    chrome.storage.local.set({ dil });
    kesForm = null; // açık form eski dilde kalmasın
    metinleriYaz();
    ciz(sonVeri);
  };
  $("sayfa").disabled = !/^https?:/.test(sekme.url || "");
  $("sayfa").onclick = () => { if (indirGonder({ url: sekme.url, dogrudan: false, sekmeId: sekme.id })) sayfaDugmesi("basladi"); };
  $("bolum").hidden = $("sayfa").disabled;
  $("bolum").ontoggle = () => { // kapalıyken görünmeyen bir aralık indirmeyi kırpmasın
    if ($("bolum").open) return $("bas").focus();
    $("bas").value = $("son").value = "";
    aralikAl();
  };

  const { kalite = "en_iyi" } = await chrome.storage.local.get("kalite");
  $("kalite").value = kalite;
  $("kalite").onchange = () => chrome.storage.local.set({ kalite: $("kalite").value });

  $("form").onsubmit = (e) => {
    e.preventDefault();
    const url = $("link").value.trim();
    if (!/^https?:\/\//.test(url)) { $("link").focus(); return; }
    const dogrudan = /\.(m3u8|mpd|mp4|webm|mkv|mov|flv|m4v)(\?|$)/i.test(url);
    if (indirGonder({ url, dogrudan, sekmeId: dogrudan ? sekme.id : undefined })) $("link").value = "";
  };
  for (const ad of ["bas", "son"]) $(ad).oninput = aralikAl;
  $("basSuAn").onclick = () => suAn("bas");
  $("sonSuAn").onclick = () => suAn("son");
  $("klasor").onclick = () => gonder({ ac: "klasor" });
  const { kapat = false } = await chrome.storage.local.get("kapat");
  $("kapat").checked = kapat;
  $("kapat").onchange = () => chrome.storage.local.set({ kapat: $("kapat").checked });
  $("temizle").onclick = () => gonder({ temizle: true });

  const oku = async () => ({ ...(await chrome.storage.session.get("medya")), ...(await chrome.storage.local.get("indirmeler")) });
  ciz(await oku());
  chrome.storage.onChanged.addListener(async (degisen) => {
    if (degisen.kapat) $("kapat").checked = !!degisen.kapat.newValue; // kapatma başlayınca kutu kendiliğinden kalkar
    if (degisen.medya || degisen.indirmeler) ciz(await oku());
  });
}

baslat().then(kapakGetir);
