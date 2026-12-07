# 🏆 BACKEND API, 3NF VERİTABANI VE GÜVENLİK TAM TEST PROTOKOLÜ (Full Test)

> **Kapsam:** Tüm API Yüzeyi, Veritabanı Migrations, JWT/OAuth2 Auth, Rate Limiting, OWASP API Security  
> **Hedef:** Yüksek eşzamanlılıkta kilitlenmeyen, güvenli ve 3NF uyumlu backend motoru.

---

## 🚀 1. Tam Test Hattı

```bash
# 1. Tüm projede migration/SQL denetimi, gizli bilgi taraması ve doğrulama:
node tools/audit.js . --only=sql
node tools/scan.js .
node tools/verify.js .

# 2. Tam API Entegrasyon Süiti:
npm run test:api
# veya:
vendor/bin/pest tests/Feature/Api

# 3. Çift Yönlü Migration Doğrulaması (Up & Down):
# Rollback -> Migrate -> Seed test edilir.

# 4. OWASP API Security Top 10 Taraması:
node tools/security.js .
```

---

## 📊 2. Kabul Kriterleri Matrisi
- **API Testleri:** %100 PASS.
- **3NF & Foreign Key:** 0 Kısıtlama Hatası.
- **Güvenlik:** 0 Açık.
- Araç çıktısı: `SONUÇ: ... FAIL=0` (SKIPPED/MANUAL satırları rapora aynen yazılır).
