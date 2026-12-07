# ⚡ NODE.JS / JAVASCRIPT DEĞİŞİKLİK VE CERRAHİ TEST STANDARDI (Delta Test)

> **Kapsam:** Node.js 18/20/22+, Express, Fastify, Vanilla JS, CommonJS, ESM  
> **Hedef:** Değiştirilen scriptin sözdizimi, donma riski ve birim testlerinin anında doğrulanması.

---

## 🚀 1. Hızlı Çalıştırma Komutları

```bash
# 1. Hızlı Node.js Test Runner ile Doğrulama:
node tools/test.js node <degistirilen_dosya_yolu> --mode=normal

# 2. Yerel Sözdizimi Denetimi (Node Syntax Check):
node --check <degistirilen_dosya_yolu>

# 3. İlgili Testi Koşturma (Node Yerleşik Test Koşucusu):
node --test <test_dosyasi_yolu>

# 4. BOM ve Yasaklı Desen Taraması:
node tools/bom.js --fix <degistirilen_dosya_yolu>
node tools/scan.js <degistirilen_dosya_yolu>
```

---

## 🔍 2. Cerrahi Kontrol Maddeleri
- **Eşitlik Operatörü:** Gevşek eşitlik (`==`) yerine katı eşitlik (`===`) kullanılmalıdır.
- **Yakalanmamış Hatalar:** Asenkron fonksiyonlarda `try/catch` veya `.catch()` zinciri eksik bırakılmamalıdır.
- **Olay Döngüsü Bloklama:** `fs.readFileSync` gibi bloklayıcı çağrılar canlı HTTP istek akışında kullanılmamalıdır.
- **BOM Koruması:** Sıfır BOM.

---

## 🎯 3. Başarı Kriteri
- `node --check`: 0 Sözdizimi Hatası.
- `node --test`: %100 PASS.
