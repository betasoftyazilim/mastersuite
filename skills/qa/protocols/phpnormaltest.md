# ⚡ PHP DEĞİŞİKLİK VE CERRAHİ TEST STANDARDI (Delta Test)

> **Kapsam:** PHP 8.2 / 8.3 / 8.4, Core PHP, Mini-MVC, Laravel, Symfony  
> **Hedef:** Değiştirilen dosyanın sözdizimi, BOM ve güvenlik açısından anında doğrulanması.

---

## 🚀 1. Hızlı Çalıştırma Komutları

```bash
# 1. Hızlı Sözdizimi ve BOM Taraması:
node tools/test.js php <degistirilen_dosya_yolu> --mode=normal
# veya doğrudan:
php -l <degistirilen_dosya_yolu>
node tools/bom.js --fix <degistirilen_dosya_yolu>

# 2. Yasaklı Desen ve Güvenlik Denetimi:
node tools/scan.js <degistirilen_dosya_yolu>

# 3. İlgili Testi Koşturma:
vendor/bin/pest --filter <DegistirilenTestVeyaMetod>
# veya:
vendor/bin/phpunit --filter <DegistirilenTestVeyaMetod>
```

---

## 🔍 2. Cerrahi Kontrol Maddeleri
- **Strict Types:** Dosya başında `declare(strict_types=1);` zorunludur.
- **Clean URL Kuralı:** Form ve linklerde `?action=...` gibi querystring'ler KESİNLİKLE YASAKTIR. Clean REST route olmalıdır.
- **PDO Parametreleri:** SQL içine değişken birleştirme yapılmamalı; daima `prepare()` ve `execute()` kullanılmalıdır.
- **BOM Koruması:** `0xEF 0xBB 0xBF` baytı 'headers already sent' hatası vereceğinden kesinlikle temizlenmelidir.

---

## 🎯 3. Başarı Kriteri
- `php -l`: `No syntax errors detected`.
- BOM taraması: 0 BOM.
- Birim testi: PASS.
