---
name: handoff
description: Create a compact 15-line context handoff summary before switching to a fresh chat tab to save tokens without losing state.
disable-model-invocation: true
---

# Handoff — Yeni Sekmeye Token Dostu Devir

Bağlam uzadığında yeni sekmede sıfır kayıpla devam etmek için projeye `docs/handoff.md` (veya `log_devir`) yaz:

1. **Hedef & Durum:** Ne istendi, hangi maddeler bitti, hangileri açık.
2. **Değişen Dosyalar:** Yalnızca dokunulan dosya yolları ve 1'er satırlık özetleri.
3. **Doğrulanan / Açık Testler:** Geçen komutlar ve varsa kalan tek hata.
4. **Sonraki İlk Adım:** Yeni sekmede ajan ilk hangi dosyayı açıp hangi adımı çalıştırmalı.
