# SERP Ranking Booster — Gerçek SERP Sıralama Puanı Yükseltme Kılavuzu

Bu kılavuz, bir web sayfasının Google arama sonuçlarında (SERP) ilk 3 sıraya tırmanmasını sağlayan algoritmik puanlama ve optimizasyon reçetesini içerir.

## 🎯 SERP Puanı Bileşenleri ve Ağırlıkları (0 - 100 Puan)
Bir sayfanın SERP'te ilk sıraya çıkabilmesi için `node tools/seotools.js serp_score <url>` denetiminde **en az 85+ puan** alması gerekir:

1. **Title CTR Magneti (15 Puan):** Parantez içi kanca `[2026 Güncel]` ve rakam kullanımı.
2. **Information Gain (15 Puan):** Rakiplerde olmayan en az 2 adet özgün veri veya vaka atıfı.
3. **Snippet Bait (15 Puan):** 40-50 kelimelik özet cevap kutusu ve sıralı liste (`<ol>`) / tablo (`<table>`).
4. **Semantik Heading Düzeni (10 Puan):** Tek bir `<h1>` ve atlamasız H1 -> H2 -> H3 akışı.
5. **Schema.org JSON-LD (10 Puan):** FAQPage, Article veya Organization zengin veri blokları.
6. **Topic Cluster İç Linkleme (10 Puan):** En az 3-5 adet ilgili iç bağlantı ve zengin çapa metin.
7. **Görsel Optimizasyonu (10 Puan):** Eksiksiz `alt` metinleri ve CLS engelleyen `width`/`height`.
8. **Kanonik & HTTPS Güvenliği (10 Puan):** Kendini referans gösteren HTTPS kanonik URL.
9. **Anahtar Kelime Dengesi (5 Puan):** %1.0 ile %2.5 arasında doğal kelime frekansı.

## ⚡ Sıralama Sıçraması İçin Uygulama Adımları
1. **Denetimi Çalıştır:** `node tools/seotools.js serp_score <hedef_url>`
2. **Eksikleri Tamamla:** Aracın verdiği `REC_1`, `REC_2` gibi somut önerileri sayfaya uygula.
3. **Sayfayı Yeniden Tara:** Puan 85+ olana kadar düzeltmeleri sürdür.
4. **Botları Davet Et:** `node tools/seotools.js ping <hedef_url>` ile Googlebot'u anında çağır.

