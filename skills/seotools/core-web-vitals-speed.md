# Core Web Vitals & Hız — Google Sıralama Sinyalleri Standartları

Core Web Vitals (CWV), kullanıcı deneyimini doğrudan ölçen ve mobil sıralamayı etkileyen resmi Google sıralama faktörüdür.

## ⏱️ 3 Temel Metrik ve Eşik Değerleri

1. **LCP (Largest Contentful Paint) — En Büyük İçerikli Boyama:**
   - **Hedef:** ≤ 2.5 saniye (Yeşil)
   - **Kritik:** > 4.0 saniye (Kırmızı)
   - *Çözüm:* Hero görselini preload (`<link rel="preload" as="image">`), web fontlarını `font-display: swap` ile yükleyin.

2. **INP (Interaction to Next Paint) — Sonraki Boyamaya Etkileşim:**
   - **Hedef:** ≤ 200 milisaniye (Yeşil)
   - **Kritik:** > 500 milisaniye (Kırmızı)
   - *Çözüm:* Uzun JavaScript görevlerini (Long Tasks > 50ms) bölün, ana iş parçacığını (Main Thread) rahatlatın.

3. **CLS (Cumulative Layout Shift) — Kümülatif Düzen Kayması:**
   - **Hedef:** ≤ 0.1 (Yeşil)
   - **Kritik:** > 0.25 (Kırmızı)
   - *Çözüm:* Her `<img>` ve `<iframe>` etiketine kesinlikle `width` ve `height` verin; dinamik reklam alanlarına önceden rezerve `min-height` tanımlayın.

## 📦 14KB AST Başlangıç Paketi Kuralı
İlk TCP paketinde (14KB) sayfanın `title`, `meta`, `canonical`, kritik CSS'i ve `<h1>` başlığı render edilmelidir.

## 🛠️ Otomatik Denetim
```bash
node tools/seotools.js lighthouse <url> [--lhci]
```

