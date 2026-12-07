---
name: self-improvement
description: Record verified bug root causes and fixes into global master-suite memory and recall past lessons before debugging.
---

# Kendi Kendini Geliştiren Hata Hafızası

Çözülen her kalıcı veya tekrarlayabilecek hata global hafızaya (`~/.master-suite/lessons.json`) kaydedilir ve yeni hatalarda ilk olarak geçmiş dersler sorgulanır.

## İş Akışı
1. **Hata İncelerken:** Önce `recall_lessons(query)` ile daha önce aynı/benzer hatanın çözülüp çözülmediğini kontrol et.
2. **Hata Çözüldüğünde:** Yalnızca doğrulama (`verification-before-completion`) geçtikten sonra `record_lesson(category, symptom, root_cause, fix)` ile kök nedeni ve kesin çözümü tek kayıt olarak ekle.
3. **Token Tasarrufu:** Yalnızca kısa kök neden ve kesin çözümü yaz; uzun log/kod yapıştırma.
