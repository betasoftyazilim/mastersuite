# ⚡ HTML / FRONTEND DEĞİŞİKLİK VE CERRAHİ TEST STANDARDI (Delta Test)

> **Kapsam:** HTML5, Bootstrap 5.3, Tailwind, Alpine.js, Svelte, Vue, Blade/Twig Şablonları  
> **Hedef:** Değiştirilen arayüz dosyasının DOM bütünlüğü, donma riski (Stuck UI) ve BOM kontrolü.

---

## 🚀 1. Hızlı Çalıştırma Komutları

```bash
# 1. Hızlı Frontend Donma ve Sözdizimi Denetimi:
node tools/test.js html <degistirilen_dosya_yolu> --mode=normal

# 2. Tanımsız Değişken (Stuck UI) Taraması:
node tools/verify.js <degistirilen_dosya_yolu>

# 3. Bootstrap ve BOM Taraması:
node tools/ui.js <degistirilen_dosya_yolu>
node tools/bom.js --fix <degistirilen_dosya_yolu>
```

---

## 🔍 2. Cerrahi Kontrol Maddeleri
- **Tek H1:** Sayfada kesinlikle yalnızca 1 adet `<h1>` bulunmalıdır.
- **DOM Etiketleri:** Tüm etiketler hiyerarşik sırada kapatılmış olmalıdır.
- **Görsel Alt Özelliği:** Tüm `<img>` etiketlerinde anlamlı `alt="..."` niteliği bulunmalıdır.
- **Tasarım Koruma:** Kullanıcı açıkça *"tasarımı değiştir"* demedikçe layout, grid ve renkler %100 korunmalıdır.
- **Dokunmatik Alan:** Butonlar ve linkler minimum `48x48px` olmalıdır.

---

## 🎯 3. Başarı Kriteri
- `verify.js`: 0 Undefined Identifiers.
- BOM: 0 BOM baytı.
