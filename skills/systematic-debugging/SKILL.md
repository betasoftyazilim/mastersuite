---
name: systematic-debugging
description: Root-cause-first debugging workflow that prevents trial-and-error token waste. Use whenever investigating bugs, runtime errors, or unexpected behavior.
---

# Sistematik Kök Neden Hata Ayıklama

Rastgele kod değiştirip denemek yerine 4 adımlı disiplinle tek seferde doğru çözümü uygula:

1. **YENİDEN ÜRET & İZLE:** Hatayı gerçek girdi/log/ekran çıktısıyla gözlemle (`agent_browser_*`, `shell_run`, `fs_read`).
2. **KÖK NEDENİ KANITLA:** Belirtiyi değil, hatayı üreten gerçek satırı, sorguyu, başlığı veya yapılandırmayı tespit et.
3. **MİNİMAL DÜZELTME & KARDEŞ TARAMA:** Yalnızca ilgili kodu düzelt ve aynı hatalı kalıbın başka dosyalarda da olup olmadığını `ast_grep_search` veya `fs_grep` ile tara.
4. **UÇTAN UCA DOĞRULA:** `verification-before-completion` kapısından geçirerek çalıştığını kanıtla.
