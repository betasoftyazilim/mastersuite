---
name: tdd
description: Enforce Red-Green-Refactor Test-Driven Development cycle before fixing bugs or implementing new features.
disable-model-invocation: true
---

# TDD — Test Güdümlü Geliştirme (Red → Green → Refactor)

## Döngü
1. **RED (Başarısız Test):** Önce beklenen davranışı veya hatayı kanıtlayan en küçük testi yaz ve çalıştır (`run_tests`); başarısız olduğunu gözlemle.
2. **GREEN (Minimum Kod):** Yalnızca o testi geçirecek en sade, temiz kodu yaz; gereksiz soyutlama ekleme.
3. **REFACTOR & DOĞRULA:** Tekrarı temizle, `verify_code` + tüm ilgili testleri tekrar çalıştır (`0 FAIL`).
