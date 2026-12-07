# ⚡ BACKEND API VE VERİTABANI DEĞİŞİKLİK TEST STANDARDI (Delta Test)

> **Kapsam:** REST API Endpointleri, SQL Sorguları, Controller/Service Katmanı, Kontratlar  
> **Hedef:** Değiştirilen endpoint'in kontrat yapısı ve sorgu performansının anında doğrulanması.

---

## 🚀 1. Hızlı Çalıştırma Komutları

```bash
# 1. Migration/SQL denetimi ve gizli bilgi taraması:
node tools/audit.js <degistirilen_dosya_yolu> --only=sql
node tools/scan.js <degistirilen_dosya_yolu>

# 2. İlgili Endpoint Entegrasyon Testi:
vendor/bin/pest --filter "<EndpointTestName>"
# veya:
npm test -- -t "GET /api/v1/..."
```

---

## 🔍 2. Cerrahi Kontrol Maddeleri
- **Standart JSON Zarfı:** Başarılı istekler `{ "status": "success", "data": ... }`, hatalar `{ "status": "error", "message": ... }` dönmelidir.
- **N+1 Sorgu Engelleme:** Eager loading uygulanmalı, döngü içinde sorgu atılmamalıdır.
- **SQL İndeks:** `EXPLAIN` analizinde Full Table Scan olmamalıdır.

---

## 🎯 3. Başarı Kriteri
- Kontrat %100 uyumlu.
- Sorgu süresi < 50ms.
- Test: PASS.
- Araç çıktısı: `SONUÇ: ... FAIL=0` (SKIPPED/MANUAL satırları rapora aynen yazılır).
