"""Yardımcı programın kullanıcıya gösterilen metinleri: Türkçe aslı → çevirileri."""
CEVIRI = {
    "Kayıttan hiçbir şey inmedi.": {
        "en": "Nothing was recorded.",
        "es": "No se grabó nada."},
    "kayıt kaydediliyor…": {
        "en": "saving recording…",
        "es": "guardando grabación…"},
    "kaydediliyor": {
        "en": "recording",
        "es": "grabando"},
    "Kayıt kaydedilemedi: ": {
        "en": "The recording could not be saved: ",
        "es": "No se pudo guardar la grabación: "},
    "Çalma listesi alınamadı: ": {
        "en": "Could not get the playlist: ",
        "es": "No se pudo obtener la lista de reproducción: "},
    "yt-dlp çıkış kodu ": {
        "en": "yt-dlp exit code ",
        "es": "código de salida de yt-dlp: "},
    "Birleştirme olmadı: ": {
        "en": "Merging failed: ",
        "es": "Error al unir: "},
    "bağlantı yenileniyor…": {
        "en": "refreshing the link…",
        "es": "renovando el enlace…"},
    "Bağlantı yenilenemedi: ": {
        "en": "The link could not be refreshed: ",
        "es": "No se pudo renovar el enlace: "},
    "bağlantı koptu, {} sn sonra yeniden denenecek": {
        "en": "connection lost, retrying in {} s",
        "es": "conexión perdida, se reintentará en {} s"},
    "Dosya bulunamadı (taşınmış ya da silinmiş olabilir).": {
        "en": "File not found (it may have been moved or deleted).",
        "es": "Archivo no encontrado (puede haberse movido o borrado)."},
    "Zaman anlaşılamadı. Örnek: 1:30:00 ya da sondan saymak için -40:00": {
        "en": "Time not understood. Example: 1:30:00, or -40:00 to count from the end",
        "es": "Tiempo no válido. Ejemplo: 1:30:00, o -40:00 para contar desde el final"},
    "Videonun süresi okunamadı.": {
        "en": "Could not read the video length.",
        "es": "No se pudo leer la duración del vídeo."},
    "Bitiş başlangıçtan sonra olmalı.": {
        "en": "The end must be after the start.",
        "es": "El fin debe ser posterior al inicio."},
    "Kesilemedi: ": {
        "en": "Cutting failed: ",
        "es": "No se pudo cortar: "},
    "adb bulunamadı (Android platform-tools kurulu olmalı).": {
        "en": "adb not found (install Android platform-tools).",
        "es": "No se encontró adb (instala Android platform-tools)."},
    "Telefon bulunamadı: kabloyla bağla, telefonda USB hata ayıklama açık ve bu bilgisayara izin verilmiş olmalı.": {
        "en": "Phone not found: connect it by cable, turn on USB debugging and allow this computer.",
        "es": "Móvil no encontrado: conéctalo por cable, activa la depuración USB y autoriza este equipo."},
    "Gönderilemedi: ": {
        "en": "Sending failed: ",
        "es": "Error al enviar: "},
    "İndirme kimliği eksik (eklentiyi yenile).": {
        "en": "Missing download ID (reload the extension).",
        "es": "Falta el identificador de descarga (recarga la extensión)."},
    "Geçersiz bağlantı: ": {
        "en": "Invalid link: ",
        "es": "Enlace no válido: "},
    "Bu yayın korumalı (DRM), indirilemez. Çevrimdışı izlemek için platformun kendi uygulamasındaki indirme özelliğini kullan.": {
        "en": "This video is protected (DRM) and cannot be downloaded. To watch offline, use the download feature in the platform's own app.",
        "es": "Este vídeo está protegido (DRM) y no se puede descargar. Para verlo sin conexión, usa la descarga de la aplicación de la plataforma."},
    "baş": {
        "en": "start",
        "es": "inicio"},
    "son": {
        "en": "end",
        "es": "fin"},
}
dil = "tr"  # eklenti her istekte gönderir


def c(metin):
    return CEVIRI[metin].get(dil, metin)
