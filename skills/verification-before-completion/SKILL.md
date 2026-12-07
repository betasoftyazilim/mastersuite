---
name: verification-before-completion
description: Enforce fresh runtime/command verification evidence before claiming any task, bugfix, or build is complete. Use at the end of every coding or debugging task.
---

# Kanıt Olmadan Tamamlama Yok (Iron Law)

Doğrulanmamış hiçbir değişiklik "bitti", "düzeltildi" veya "çalışıyor" olarak raporlanamaz.

## 5 Adımlı Kanıt Kapısı
1. **BELİRLE:** Bu iddiayı hangi komut, test veya canlı kontrol kanıtlar? (`verify_code`, `run_tests`, `php -l`, `agent_browser_open`, `curl` vb.)
2. **ÇALIŞTIR:** İlgili kontrolü **son düzenlemeden sonra** taze olarak çalıştır.
3. **OKU:** Çıktının tamamını ve çıkış kodunu (`exit code`) oku; kısmi başarıyı tam başarı sayma.
4. **DOĞRULA:** Çıktı tüm isterleri karşılıyor mu? Karşılamıyorsa açık kalan/hata veren noktayı net yaz.
5. **RAPORLA:** Yalnızca gözlenen komut ve çıktıyı tek satırda belirterek sonucu paylaş.
