const $ = (id) => document.getElementById(id);
const gonder = (m) => chrome.runtime.sendMessage(m);
let sekme;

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
  return tamam ? aralik : null;
}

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
  setTimeout(() => bas.focus());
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
  const ul = $("bulunan");
  ul.replaceChildren();
  if (!liste.length) ul.append(oge("li", "not", t("bulunanYok")));
  // HLS ana listesi önce gelir; yt-dlp ondan en iyi kaliteyi seçer.
  for (const m of liste) {
    const li = oge("li");
    const { ad, host } = kisaAd(m.url);
    const yazi = oge("span", "ad", ad + " ");
    const akis = m.tur === "HLS" || m.tur === "DASH"; // liste dosyasının boyutu videonunki değil
    yazi.title = m.url;
    yazi.append(oge("small", "", [akis ? "" : boyutYaz(m.boyut), host].filter(Boolean).join(" · ")));
    const dugme = oge("button", "ikincil", t("indir"));
    dugme.onclick = () => { if (indirGonder({ url: m.url, dogrudan: true, basliklar: m.basliklar, sekmeId: sekme.id })) dugme.textContent = t("basladi"); };
    li.append(oge("span", "etiket " + m.tur, m.tur), yazi, dugme);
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
    if (i.durum === "hata" && i.istek) {
      const devam = oge("button", "ikincil", t("devam"));
      devam.title = t("devamNot");
      devam.onclick = () => gonder({ devam: id });
      satir.append(devam);
    }
    if (i.durum === "suruyor" && i.canli) {
      const bitir = oge("button", "ikincil", t("kaydiBitir"));
      bitir.title = t("kaydiBitirNot");
      bitir.onclick = () => gonder({ bitir: id });
      satir.append(bitir);
    }
    if (i.durum === "suruyor" || i.durum === "sirada" || i.durum === "hata") {
      const iptal = oge("button", "ikincil", i.durum === "hata" ? t("sil") : t("iptal"));
      iptal.title = i.durum === "hata" ? t("silNot") : t("iptalNot");
      iptal.onclick = () => gonder({ iptal: id });
      satir.append(iptal);
    } else if (i.dosya) {
      const kes = oge("button", "ikincil", t("kes"));
      kes.title = t("kesNot");
      kes.onclick = () => { acikKes = acikKes === id ? null : id; ciz(sonVeri); };
      const tel = oge("button", "ikincil", t("telefona"));
      tel.title = t("telefonaNot");
      tel.onclick = () => gonder({ telefon: id });
      const goster = oge("button", "ikincil", t("goster"));
      goster.onclick = () => gonder({ ac: i.dosya });
      satir.append(kes, tel, goster);
    }
    li.append(satir);
    if ((i.durum === "suruyor" && !i.canli) || i.durum === "bitti") {
      const cizgi = oge("div", "cizgi"), dolu = oge("i");
      dolu.style.width = (i.yuzde || 0) + "%";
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

// Sayfadaki sabit metinler: data-t (yazı), data-t-title, data-t-placeholder.
function metinleriYaz() {
  document.documentElement.lang = dil;
  for (const e of document.querySelectorAll("[data-t]")) e.textContent = t(e.dataset.t);
  for (const e of document.querySelectorAll("[data-t-title]")) e.title = t(e.dataset.tTitle);
  for (const e of document.querySelectorAll("[data-t-placeholder]")) e.placeholder = t(e.dataset.tPlaceholder);
  const sayfaHost = (() => { try { return new URL(sekme.url).hostname; } catch { return ""; } })();
  $("sayfa").textContent = t("sayfa") + (sayfaHost ? " — " + sayfaHost : "");
  aralikAl();
}

async function baslat() {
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
  $("sayfa").onclick = () => { if (indirGonder({ url: sekme.url, dogrudan: false, sekmeId: sekme.id })) $("sayfa").textContent = t("basladi"); };
  $("claude").disabled = $("sayfa").disabled;
  $("claude").onclick = () => { if (indirGonder({ url: sekme.url, dogrudan: false, sekmeId: sekme.id, claude: true })) $("claude").textContent = t("basladi"); };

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

baslat();
