# 🏆 PHP TAM REGRESYON, GÜVENLİK VE ENTEGRASYON PROTOKOLÜ (Full Test)

> **Kapsam:** Tüm PHP Projesi, REST API'ler, Veritabanı Katmanı, OWASP Top 10 ve Sunucu Uç Noktaları  
> **Hedef:** Sıfır güvenlik açığı, tam tip güvenliği ve HTTP 200 kararlılığı.

---

## 🚀 1. Tam Test Hattı

```bash
# 1. Master Suite Test Runner ile Tam PHP Testi:
node tools/test.js php . --mode=full

# 2. Tüm Projede Sözdizimi ve BOM Taraması:
find . -name "*.php" -not -path "./vendor/*" -exec php -l {} +
node tools/bom.js --fix .

# 3. Kapsamlı Test Süiti (Pest / PHPUnit):
vendor/bin/pest --coverage --min=80

# 4. Statik Tip Analizi (PHPStan Seviye 8):
vendor/bin/phpstan analyse -c phpstan.neon --level=8

# 5. OWASP Güvenlik Taraması:
node tools/security.js .

# 6. Canlı HTTP 500 Ping Testi:
curl -s -o /dev/null -w "%{http_code}" http://localhost:8000/
```

---

## 📊 2. Kabul Kriterleri Matrisi
- **Sözdizimi & BOM:** %100 Hatasız, 0 BOM.
- **PHPStan:** Seviye 8 / 0 Error.
- **OWASP:** 0 Kritik / Yüksek Güvenlik Zafiyeti.
- **Uç Nokta Durumu:** HTTP 200 OK (500 veya 404 kabul edilmez).
